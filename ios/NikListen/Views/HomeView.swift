import NikListenCore
import SwiftUI

/** Spotui Home: Avatar + green/gray filter pills, 2-col 4x2 Shortcut Grid, Jump back in, Made For Nik & InnerTube shelves. */
struct HomeView: View {
    @EnvironmentObject private var player: Player
    @EnvironmentObject private var library: Library
    @Environment(\.openRoute) private var openRoute
    @State private var shelves: [HomeShelf] = []
    @State private var continuation: String?
    @State private var loading = false
    @State private var error: String?
    @State private var filter: Filter = .all

    enum Filter: String, CaseIterable {
        case all = "All", music = "Music"
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 24) {
                topBar
                shortcutGrid
                if !library.recent.isEmpty {
                    shelf(title: "Jump back in", items: library.recent.map {
                        ShelfItem(title: $0.title, subtitle: $0.artist, thumbnailUrl: $0.thumbnailUrl, videoId: $0.videoId, browseId: nil, explicit: $0.isExplicit == true)
                    }, songs: library.recent)
                }
                ForEach(Array(shelves.enumerated()), id: \.offset) { idx, s in
                    shelf(title: idx == 0 ? "Made For Nik" : s.title, strapline: s.strapline, items: s.items)
                }
                if loading {
                    ProgressView().tint(Theme.accent).frame(maxWidth: .infinity).padding()
                } else if let error, shelves.isEmpty {
                    ErrorState(message: error) { Task { await load() } }
                } else if continuation != nil {
                    Color.clear.frame(height: 1).onAppear { Task { await loadMore() } }
                }
            }
            .padding(.vertical, 12)
        }
        .background(Theme.background)
        .refreshable { await load() }
        .task { if shelves.isEmpty { await load() } }
        .toolbar(.hidden, for: .navigationBar)
    }

    private var topBar: some View {
        HStack(spacing: 10) {
            NavigationLink { AppearanceView() } label: {
                Text("N")
                    .font(.subheadline.weight(.heavy))
                    .foregroundStyle(.black)
                    .frame(width: 34, height: 34)
                    .background(Circle().fill(Theme.orangeBadge))
            }
            ForEach(Filter.allCases, id: \.self) { f in
                let on = filter == f
                Button { filter = f } label: {
                    Text(f.rawValue)
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(on ? .black : .white)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 7)
                        .background(Capsule().fill(on ? Theme.accent : Theme.card))
                }
                .buttonStyle(.plain)
            }
            Spacer()
            Button { Task { await load() } } label: {
                Image(systemName: "arrow.clockwise").foregroundStyle(.white.opacity(0.8))
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal)
    }

    @ViewBuilder private var shortcutGrid: some View {
        let items = Array(shelves.flatMap(\.items).prefix(6))
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
            if !library.liked.isEmpty {
                Button { player.play(library.liked) } label: {
                    shortcutTile(title: "Liked Songs (\(library.liked.count))", url: library.liked.first?.thumbnailUrl, isLiked: true)
                }
                .buttonStyle(.plain)
            }
            ForEach(items) { item in
                Button { open(item, in: items, songs: nil) } label: {
                    shortcutTile(title: item.title, url: item.thumbnailUrl, isLiked: false)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal)
    }

    private func shortcutTile(title: String, url: String?, isLiked: Bool) -> some View {
        HStack(spacing: 10) {
            if isLiked {
                ZStack {
                    LinearGradient(colors: [Color(red: 0.27, green: 0.04, blue: 0.96), Color(red: 0.77, green: 0.94, blue: 0.85)], startPoint: .topLeading, endPoint: .bottomTrailing)
                    Image(systemName: "heart.fill").foregroundStyle(.white)
                }
                .frame(width: 56, height: 56)
            } else {
                Artwork(url: url, corner: 0).frame(width: 56, height: 56)
            }
            Text(title)
                .font(.caption.weight(.bold))
                .lineLimit(2)
                .multilineTextAlignment(.leading)
            Spacer(minLength: 4)
        }
        .frame(height: 56)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
    }

    private func shelf(title: String, strapline: String = "", items: [ShelfItem], songs: [Song]? = nil) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(title: title, strapline: strapline).padding(.horizontal)
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: 14) {
                    ForEach(items) { item in
                        Button { open(item, in: items, songs: songs) } label: { ShelfCard(item: item) }
                            .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal)
            }
        }
    }

    private func open(_ item: ShelfItem, in items: [ShelfItem], songs: [Song]?) {
        if let browseId = item.browseId {
            openRoute?(.of(browseId: browseId, title: item.title))
        } else if let songs, let i = songs.firstIndex(where: { $0.videoId == item.videoId }) {
            player.play(songs, from: i)
        } else if let song = item.song {
            player.play([song])
        }
    }

    private func load() async {
        loading = true
        defer { loading = false }
        do {
            let page = try await MusicRepository.home()
            shelves = page.shelves
            continuation = page.continuation
            error = nil
        } catch {
            self.error = "Couldn't load Home. \(error)"
        }
    }

    private func loadMore() async {
        guard let token = continuation, !loading else { return }
        continuation = nil
        if let page = try? await MusicRepository.moreHome(token) {
            shelves += page.shelves.filter { s in !shelves.contains { $0.title == s.title } }
            continuation = page.continuation
        }
    }
}
