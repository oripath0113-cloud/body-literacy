import { useEffect, useRef, useState } from 'react'
import { parseMedia } from '../lib/media'

interface Props {
  url: string
  enforce: boolean
  onWatched: () => void
}

function loadYouTube(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve()
  return new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      resolve()
    }
    if (!document.getElementById('yt-iframe-api')) {
      const script = document.createElement('script')
      script.id = 'yt-iframe-api'
      script.src = 'https://www.youtube.com/iframe_api'
      document.head.appendChild(script)
    }
  })
}

function loadVimeo(): Promise<void> {
  if (window.Vimeo?.Player) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const existing = document.getElementById('vimeo-player-api')
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      return
    }
    const script = document.createElement('script')
    script.id = 'vimeo-player-api'
    script.src = 'https://player.vimeo.com/api/player.js'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('vimeo'))
    document.head.appendChild(script)
  })
}

export function VideoGate({ url, enforce, onWatched }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const enforceRef = useRef(enforce)
  const onWatchedRef = useRef(onWatched)
  const maxRef = useRef(0)
  const doneRef = useRef(false)
  const [status, setStatus] = useState('영상을 준비하고 있어요.')
  const media = parseMedia(url)
  enforceRef.current = enforce
  onWatchedRef.current = onWatched

  useEffect(() => {
    doneRef.current = false
    maxRef.current = 0
    const finish = () => {
      if (doneRef.current) return
      doneRef.current = true
      setStatus(enforceRef.current ? '영상을 모두 봤어요. 다음으로 가 주세요.' : '영상을 끝까지 봤어요.')
      onWatchedRef.current()
    }
    if (!enforce) setStatus('연습 중이거나 이미 본 영상이에요. 넘겨도 됩니다.')
    else setStatus('끝까지 봐야 다음으로 넘어갈 수 있어요. 건너뛰기는 되감깁니다.')

    const node = mountRef.current
    if (!node) return
    let cancelled = false
    let timer = 0
    let yt: YTPlayer | null = null
    let vimeo: VimeoPlayer | null = null

    if (media.type === 'unknown') {
      setStatus('영상 주소를 읽지 못했어요. 유튜브, 비메오, mp4 주소를 넣어 주세요.')
      return
    }

    if (media.type === 'file') return () => undefined

    if (media.type === 'youtube') {
      loadYouTube().then(() => {
        if (cancelled || !mountRef.current || !window.YT) return
        mountRef.current.innerHTML = ''
        const holder = document.createElement('div')
        mountRef.current.appendChild(holder)
        yt = new window.YT.Player(holder, {
          videoId: media.id,
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            disablekb: enforceRef.current ? 1 : 0,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (enforceRef.current) setStatus('재생이 끝나면 다음 버튼이 켜져요.')
            },
            onStateChange: (event) => {
              if (event.data === window.YT?.PlayerState.ENDED) finish()
            },
            onError: () => setStatus('이 영상은 여기서 재생되지 않아요. 공개 범위나 임베드 허용을 확인해 주세요.'),
          },
        })
        timer = window.setInterval(() => {
          if (!yt || !enforceRef.current) return
          const current = yt.getCurrentTime()
          const duration = yt.getDuration()
          if (!Number.isFinite(current) || !Number.isFinite(duration) || duration <= 0) return
          if (current > maxRef.current + 2.8) {
            yt.seekTo(maxRef.current, true)
            return
          }
          maxRef.current = Math.max(maxRef.current, current)
          if (current >= duration - 0.6) finish()
        }, 500)
      })
    }

    if (media.type === 'vimeo') {
      loadVimeo()
        .then(() => {
          if (cancelled || !mountRef.current || !window.Vimeo) return
          mountRef.current.innerHTML = ''
          const iframe = document.createElement('iframe')
          iframe.src = `https://player.vimeo.com/video/${media.id}?title=0&byline=0&portrait=0`
          iframe.allow = 'autoplay; fullscreen; picture-in-picture'
          mountRef.current.appendChild(iframe)
          vimeo = new window.Vimeo.Player(iframe)
          vimeo.on('timeupdate', (data) => {
            const seconds = data.seconds ?? 0
            if (enforceRef.current && seconds > maxRef.current + 2.8) {
              void vimeo?.setCurrentTime(maxRef.current)
              return
            }
            maxRef.current = Math.max(maxRef.current, seconds)
          })
          vimeo.on('ended', finish)
          setStatus(enforceRef.current ? '재생이 끝나면 다음 버튼이 켜져요.' : '연습 영상이에요.')
        })
        .catch(() => setStatus('비메오 플레이어를 불러오지 못했어요.'))
    }

    return () => {
      cancelled = true
      window.clearInterval(timer)
      try { yt?.destroy() } catch { /* 이미 사라진 플레이어 */ }
      try { vimeo?.destroy() } catch { /* 이미 사라진 플레이어 */ }
    }
    // 시청 완료로 enforce가 바뀌어도 플레이어를 다시 만들지 않습니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  if (media.type === 'file') {
    return (
      <div>
        <div className="video-frame">
          <video
            ref={videoRef}
            src={media.url}
            controls
            playsInline
            onTimeUpdate={() => {
              const el = videoRef.current
              if (!el || !enforce) return
              if (el.currentTime > maxRef.current + 1.2) {
                el.currentTime = maxRef.current
                return
              }
              maxRef.current = Math.max(maxRef.current, el.currentTime)
            }}
            onEnded={() => {
              setStatus('영상을 모두 봤어요. 다음으로 가 주세요.')
              onWatched()
            }}
          />
        </div>
        <p className="video-status">{enforce ? '끝까지 봐야 다음으로 넘어갈 수 있어요.' : '연습 중이거나 이미 본 영상이에요.'}</p>
      </div>
    )
  }

  return (
    <div>
      <div className="video-frame">
        <div className="video-mount" ref={mountRef} />
      </div>
      <p className="video-status">{status}</p>
    </div>
  )
}
