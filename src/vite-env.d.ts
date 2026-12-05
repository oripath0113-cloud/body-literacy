/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
}

interface KakaoAuth {
  login: (options: {
    scope?: string
    success?: (response: unknown) => void
    fail?: (error: unknown) => void
  }) => void
  getAccessToken?: () => string
}

interface KakaoAPI {
  request: (options: {
    url: string
    success?: (response: KakaoProfileResponse) => void
    fail?: (error: unknown) => void
  }) => void
}

interface KakaoProfileResponse {
  id: number | string
  kakao_account?: {
    email?: string
    phone_number?: string
    profile?: { nickname?: string }
  }
}

interface KakaoSDK {
  init: (key: string) => void
  isInitialized: () => boolean
  Auth: KakaoAuth
  API: KakaoAPI
}

interface YTPlayer {
  destroy: () => void
  getCurrentTime: () => number
  getDuration: () => number
  seekTo: (seconds: number, allowSeekAhead: boolean) => void
  getPlayerState: () => number
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string
      playerVars?: Record<string, string | number>
      events?: {
        onReady?: (event: { target: YTPlayer }) => void
        onStateChange?: (event: { data: number; target: YTPlayer }) => void
        onError?: (event: { data: number }) => void
      }
    },
  ) => YTPlayer
  PlayerState: { ENDED: number; PLAYING: number; PAUSED: number; CUED: number }
}

interface VimeoPlayer {
  on: (event: string, callback: (data: { seconds?: number; duration?: number }) => void) => void
  destroy: () => void
  setCurrentTime: (seconds: number) => Promise<unknown>
  off: (event: string) => void
}

interface Window {
  Kakao?: KakaoSDK
  YT?: YTNamespace
  onYouTubeIframeAPIReady?: () => void
  Vimeo?: { Player: new (element: HTMLElement) => VimeoPlayer }
}
