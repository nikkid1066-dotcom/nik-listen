import NikListenCore
import SwiftUI

/** Spotui 3-tab bottom bar + floating #2E2744 MiniPlayer card. */
struct RootView: View {
    @EnvironmentObject private var player: Player
    @State private var showPlayer = false

    var body: some View {
        TabView {
            RoutedStack { HomeView() }
                .safeAreaInset(edge: .bottom) { miniSpace }
                .tabItem { Label("Home", systemImage: "house.fill") }
            RoutedStack { SearchView() }
                .safeAreaInset(edge: .bottom) { miniSpace }
                .tabItem { Label("Search", systemImage: "magnifyingglass") }
            RoutedStack { LibraryView() }
                .safeAreaInset(edge: .bottom) { miniSpace }
                .tabItem { Label("Your Library", systemImage: "square.stack.fill") }
        }
        .tint(Theme.accent)
        .overlay(alignment: .bottom) {
            if player.current != nil {
                MiniPlayer { showPlayer = true }
                    .padding(.horizontal, 10)
                    .padding(.bottom, 54)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.spring(response: 0.35, dampingFraction: 0.85), value: player.current?.videoId)
        .sheet(isPresented: $showPlayer) {
            PlayerView()
                .presentationDragIndicator(.visible)
        }
        .background(Theme.background.ignoresSafeArea())
    }

    @ViewBuilder private var miniSpace: some View {
        if player.current != nil { Color.clear.frame(height: 68) }
    }
}

/** Spotui floating MiniPlayer card (#2E2744 with progress strip, + Like, Play/Pause). */
struct MiniPlayer: View {
    @EnvironmentObject private var player: Player
    @EnvironmentObject private var library: Library
    let open: () -> Void

    var body: some View {
        if let song = player.current {
            VStack(spacing: 0) {
                GeometryReader { geo in
                    let frac = player.duration > 0 ? min(1, max(0, player.position / player.duration)) : 0
                    ZStack(alignment: .leading) {
                        Rectangle().fill(Color.white.opacity(0.16))
                        Rectangle().fill(Color.white).frame(width: geo.size.width * frac)
                    }
                }
                .frame(height: 2)

                HStack(spacing: 10) {
                    Artwork(url: song.thumbnailUrl, corner: 6).frame(width: 42, height: 42)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(song.title).font(.subheadline.weight(.bold)).lineLimit(1)
                        SubtitleLine(text: song.artist, explicit: song.isExplicit == true, font: .caption)
                    }
                    Spacer(minLength: 4)
                    Button { library.toggleLike(song) } label: {
                        Image(systemName: library.isLiked(song) ? "checkmark.circle.fill" : "plus.circle")
                            .font(.title3)
                            .foregroundStyle(library.isLiked(song) ? Theme.accent : .white)
                    }
                    .buttonStyle(.plain)
                    Button { player.toggle() } label: {
                        if player.isBuffering && !player.isPlaying {
                            ProgressView().scaleEffect(0.75).frame(width: 36, height: 36)
                        } else {
                            Image(systemName: player.isPlaying ? "pause.fill" : "play.fill")
                                .font(.system(size: 18, weight: .bold))
                                .frame(width: 36, height: 36)
                        }
                    }
                    .buttonStyle(.plain)
                }
                .padding(.horizontal, 12)
                .frame(height: 56)
            }
            .background(Theme.miniTint, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(.white.opacity(0.1)))
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            .shadow(color: .black.opacity(0.45), radius: 14, y: 8)
            .contentShape(Rectangle())
            .onTapGesture(perform: open)
            .gesture(DragGesture(minimumDistance: 20).onEnded { v in
                if v.translation.height < -30 { open() } else if v.translation.width < -60 { player.next() } else if v.translation.width > 60 { player.previous() }
            })
        }
    }
}
