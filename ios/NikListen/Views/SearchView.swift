import NikListenCore
import SwiftUI

/** Spotui Search: White search box, vibrant Browse All category tiles, live suggestions & results. */
struct SearchView: View {
    @EnvironmentObject private var player: Player
    @EnvironmentObject private var library: Library
    @Environment(\.openRoute) private var openRoute
    @State private var query = ""
    @State private var results: [SearchResult] = []
    @State private var suggestions: [String] = []
    @State private var searching = false
    @State private var error: String?
    @State private var searched = ""

    private let browseCategories: [(name: String, q: String, color: Color)] = [
        ("Bollywood", "Bollywood Top Songs", Color(red: 0.91, green: 0.07, blue: 0.36)),
        ("Pop", "Global Pop Hits", Color(red: 0.08, green: 0.54, blue: 0.03)),
        ("Hip-Hop", "Hip Hop Rap Hits", Color(red: 0.73, green: 0.36, blue: 0.03)),
        ("Indie", "Indie Acoustic Chill", Color(red: 0.55, green: 0.40, blue: 0.67)),
        ("Punjabi", "Punjabi Hits", Color(red: 0.88, green: 0.20, blue: 0.0)),
        ("Lo-Fi", "Lofi Study Beats", Color(red: 0.12, green: 0.20, blue: 0.39)),
        ("Workout", "Workout Energy", Color(red: 0.31, green: 0.22, blue: 0.31)),
        ("Chill", "Late Night Chill", Color(red: 0.15, green: 0.52, blue: 0.42)),
    ]

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 10) {
                    Image(systemName: "magnifyingglass").foregroundStyle(.black)
                    TextField("What do you want to listen to?", text: $query)
                        .foregroundStyle(.black)
                        .submitLabel(.search)
                        .onSubmit { submit() }
                    if !query.isEmpty {
                        Button { query = ""; searched = ""; results = [] } label: {
                            Image(systemName: "xmark.circle.fill").foregroundStyle(.gray)
                        }
                    }
                }
                .padding(.horizontal, 14)
                .frame(height: 46)
                .background(.white, in: RoundedRectangle(cornerRadius: 8))

                if query != searched, !suggestions.isEmpty {
                    ForEach(suggestions, id: \.self) { s in
                        Button { query = s; submit() } label: {
                            Label(s, systemImage: "magnifyingglass").foregroundStyle(.white)
                        }
                        .padding(.vertical, 4)
                    }
                }

                if searching {
                    ProgressView().tint(Theme.accent).frame(maxWidth: .infinity).padding()
                } else if let error {
                    ErrorState(message: error) { submit() }
                } else if !searched.isEmpty && results.isEmpty {
                    Text("Nothing found for “\(searched)”").foregroundStyle(Theme.subtle)
                } else if !results.isEmpty {
                    ForEach(results) { r in row(r) }
                } else {
                    if !library.searches.isEmpty {
                        HStack {
                            Text("Recent searches").font(.subheadline.weight(.bold))
                            Spacer()
                            Button("Clear") { library.clearSearches() }.font(.caption).foregroundStyle(Theme.subtle)
                        }
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(library.searches, id: \.self) { s in
                                    Button { query = s; submit() } label: {
                                        Text(s).font(.caption.weight(.semibold)).padding(.horizontal, 12).padding(.vertical, 7).background(Theme.card, in: Capsule())
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                    }

                    Text("Browse all").font(.title3.weight(.bold)).padding(.top, 6)
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                        ForEach(browseCategories, id: \.name) { cat in
                            Button { query = cat.q; submit() } label: {
                                ZStack(alignment: .topLeading) {
                                    RoundedRectangle(cornerRadius: 8).fill(cat.color)
                                    Text(cat.name).font(.headline.weight(.heavy)).padding(14)
                                }
                                .frame(height: 92)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .padding()
        }
        .background(Theme.background)
        .navigationTitle("Search")
        .task(id: query) {
            guard !query.isEmpty, query != searched else { suggestions = []; return }
            try? await Task.sleep(nanoseconds: 250_000_000)
            suggestions = (try? await MusicRepository.suggestions(query)) ?? []
        }
    }

    @ViewBuilder private func row(_ r: SearchResult) -> some View {
        switch r {
        case let .topTrack(song):
            Button { player.play([song]) } label: {
                HStack(spacing: 14) {
                    Artwork(url: song.thumbnailUrl, size: Art.card, corner: 10).frame(width: 84, height: 84)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Top result").font(.caption.weight(.semibold)).foregroundStyle(Theme.subtle)
                        Text(song.title).font(.title3.weight(.bold)).lineLimit(2)
                        SubtitleLine(text: song.artist, explicit: song.isExplicit == true)
                    }
                    Spacer()
                    Image(systemName: "play.circle.fill").font(.system(size: 40)).foregroundStyle(Theme.accent)
                }
                .padding(12)
                .background(Theme.card, in: RoundedRectangle(cornerRadius: 12))
            }
            .buttonStyle(.plain)
        case let .track(song):
            SongRow(song: song) { player.play([song]) }
        case let .browse(item):
            Button { openRoute?(item.type == .artist || item.browseId.hasPrefix("UC") ? .artist(browseId: item.browseId) : .collection(browseId: item.browseId, title: item.title)) } label: {
                HStack(spacing: 12) {
                    Artwork(url: item.thumbnailUrl, circle: item.type == .artist).frame(width: 50, height: 50)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(item.title).font(.body.weight(.medium)).lineLimit(1)
                        SubtitleLine(text: item.subtitle, explicit: item.explicit)
                    }
                    Spacer()
                    Image(systemName: "chevron.right").foregroundStyle(Theme.subtle)
                }
            }
            .buttonStyle(.plain)
        }
    }

    private func submit() {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return }
        searched = q
        suggestions = []
        library.recordSearch(q)
        searching = true
        error = nil
        Task {
            defer { searching = false }
            do { results = try await MusicRepository.search(q) } catch { self.error = "Couldn't search. \(error)" }
        }
    }
}
