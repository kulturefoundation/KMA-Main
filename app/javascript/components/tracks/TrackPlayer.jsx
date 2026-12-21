import React, { useEffect, useRef, useState } from 'react'
import WaveSurfer from 'wavesurfer.js'
import { Play, Pause } from 'lucide-react'
import useAudioStore from '../../stores/audioStore'

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

function hasUsablePeaks(peaks) {
  if (!Array.isArray(peaks) || peaks.length === 0) return false
  if (Array.isArray(peaks[0])) {
    return peaks[0].length > 0 && peaks[0].some((v) => typeof v === 'number' && Number.isFinite(v))
  }
  return peaks.some((v) => typeof v === 'number' && Number.isFinite(v))
}

export default function TrackPlayer({
  url,
  peaks,
  height = 45,
  id,
  duration: initialDuration,
  waveColor = '#d9d3c6',
  progressColor = '#9a7938',
  cursorColor = '#0a0a08',
  onTogglePlay,
  isPlaying: isPlayingProp,
}) {
  const waveformRef = useRef(null)
  const wavesurfer = useRef(null)
  const isCurrentTrackRef = useRef(false)
  const isWaveReadyRef = useRef(false)
  const currentTrackId = useAudioStore((state) => state.currentTrackId)
  const storeIsPlaying = useAudioStore((state) => state.isPlaying)
  const storeDuration = useAudioStore((state) => state.duration)
  const storePlay = useAudioStore((state) => state.play)
  const storePause = useAudioStore((state) => state.pause)
  const trackId = `${id}`
  const isCurrentTrack = currentTrackId !== null && `${currentTrackId}` === trackId
  const isTrackPlaying = typeof isPlayingProp === 'boolean' ? isPlayingProp : (isCurrentTrack && storeIsPlaying)
  const canRenderWaveform = hasUsablePeaks(peaks)

  const [progress, setProgress] = useState(0)
  const [position, setPosition] = useState(0)
  const [waveFailed, setWaveFailed] = useState(false)

  const numericInitialDuration = Number(initialDuration)
  const effectiveDuration =
    (isCurrentTrack && Number.isFinite(storeDuration) && storeDuration > 0
      ? storeDuration
      : null) ||
    (Number.isFinite(numericInitialDuration) && numericInitialDuration > 0
      ? numericInitialDuration
      : null)

  const getWaveDuration = () => {
    const duration = wavesurfer.current?.getDuration()
    return Number.isFinite(duration) && duration > 0 ? duration : null
  }

  useEffect(() => {
    isCurrentTrackRef.current = isCurrentTrack
  }, [isCurrentTrack])

  useEffect(() => {
    setWaveFailed(false)
  }, [url, peaks])

  useEffect(() => {
    if (!url || !canRenderWaveform || waveFailed || !waveformRef.current) return

    let instance = null
    try {
      instance = WaveSurfer.create({
        container: waveformRef.current,
        backend: 'MediaElement',
        waveColor,
        progressColor,
        height,
        barWidth: 2,
        barGap: 3,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        cursorWidth: 1,
        cursorColor,
        responsive: true,
        interact: false,
      })
      wavesurfer.current = instance
    } catch (error) {
      console.error('Waveform initialization failed:', error)
      setWaveFailed(true)
      return
    }

    const handleWaveformClick = (event) => {
      if (!wavesurfer.current || !isCurrentTrackRef.current || !isWaveReadyRef.current) return

      const rect = event.currentTarget.getBoundingClientRect()
      if (!rect.width) return

      const duration = getWaveDuration()
      if (!duration) return

      const rawPercent = (event.clientX - rect.left) / rect.width
      const percent = Math.min(Math.max(rawPercent, 0), 1)
      const nextPosition = duration * percent

      try {
        wavesurfer.current.seekTo(percent)
      } catch (error) {
        console.error('Waveform seek failed:', error)
        return
      }

      document.dispatchEvent(
        new CustomEvent(`audio-process-mouseup-${trackId}`, {
          detail: {
            trackId: id,
            position: nextPosition,
            percent,
          },
        })
      )
    }

    instance.on('ready', () => {
      isWaveReadyRef.current = true
      instance.getWrapper()?.addEventListener('click', handleWaveformClick)
    })

    instance.on('error', () => {
      isWaveReadyRef.current = false
      setWaveFailed(true)
    })

    try {
      const loadResult = instance.load(url, peaks)
      if (loadResult && typeof loadResult.catch === 'function') {
        loadResult.catch(() => {
          isWaveReadyRef.current = false
          setWaveFailed(true)
        })
      }
    } catch {
      isWaveReadyRef.current = false
      setWaveFailed(true)
    }

    return () => {
      isWaveReadyRef.current = false
      try {
        instance.getWrapper()?.removeEventListener('click', handleWaveformClick)
        instance.destroy()
      } catch {
        // Ignore cleanup errors from partially initialized instances
      }
      if (wavesurfer.current === instance) {
        wavesurfer.current = null
      }
    }
  }, [url, peaks, height, id, trackId, canRenderWaveform, waveFailed, waveColor, progressColor, cursorColor])

  useEffect(() => {
    if (!isCurrentTrack) {
      setProgress(0)
      setPosition(0)
    }
    if (!wavesurfer.current || isCurrentTrack || !isWaveReadyRef.current) return

    const duration = getWaveDuration()
    if (!duration) return

    try {
      wavesurfer.current.seekTo(0)
    } catch (error) {
      console.error('Waveform reset failed:', error)
    }
  }, [isCurrentTrack])

  useEffect(() => {
    const handleAudioProgress = (event) => {
      const { percent, position: pos } = event.detail || {}
      if (typeof percent === 'number' && Number.isFinite(percent)) {
        const clampedPercent = Math.min(Math.max(percent, 0), 1)
        setProgress(clampedPercent)
        if (typeof pos === 'number' && Number.isFinite(pos)) {
          setPosition(pos)
        }
        if (wavesurfer.current && isWaveReadyRef.current) {
          const duration = getWaveDuration()
          if (duration) {
            try {
              wavesurfer.current.seekTo(clampedPercent)
            } catch (error) {
              console.error('Waveform progress sync failed:', error)
            }
          }
        }
      }
    }

    document.addEventListener(`audio-process-${trackId}`, handleAudioProgress)
    return () => {
      document.removeEventListener(`audio-process-${trackId}`, handleAudioProgress)
    }
  }, [trackId])

  const handleToggle = () => {
    if (onTogglePlay) {
      onTogglePlay()
      return
    }
    if (isTrackPlaying) {
      storePause()
    } else {
      storePlay(trackId)
    }
  }

  const handleRailSeek = (event) => {
    if (!isCurrentTrack || !effectiveDuration) {
      handleToggle()
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    if (!rect.width) return
    const percent = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1)
    const nextPosition = effectiveDuration * percent
    setProgress(percent)
    setPosition(nextPosition)
    document.dispatchEvent(
      new CustomEvent(`audio-process-mouseup-${trackId}`, {
        detail: {
          trackId: id,
          position: nextPosition,
          percent,
        },
      })
    )
  }

  if (!canRenderWaveform || waveFailed) {
    return (
      <div className="track-player flex items-center gap-4">
        <button
          type="button"
          onClick={handleToggle}
          aria-label={isTrackPlaying ? 'Pause recording' : 'Play recording'}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#0a0a08] bg-[#0a0a08] text-[#faf8f3] transition hover:border-[#9a7938] hover:bg-[#9a7938]"
        >
          {isTrackPlaying ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4 translate-x-[1px]" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-[#6a655a]">
            <span>{isTrackPlaying ? 'Playing stream' : isCurrentTrack ? 'Paused' : 'Ready to stream'}</span>
            <span className="font-mono tabular-nums text-[#4f4b43]">
              {formatTime(position)}
              {effectiveDuration ? ` / ${formatTime(effectiveDuration)}` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={handleRailSeek}
            aria-label="Seek audio position"
            className="mt-2.5 flex h-5 w-full cursor-pointer items-center bg-transparent text-left"
          >
            <span className="relative block h-1.5 w-full bg-[#e8e2d6]">
              <span
                className="block h-full bg-[#9a7938] transition-[width] duration-150"
                style={{ width: `${Math.round(progress * 1000) / 10}%` }}
              />
              {isCurrentTrack && (
                <span
                  className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#0a0a08] bg-[#faf8f3]"
                  style={{ left: `${Math.round(progress * 1000) / 10}%` }}
                />
              )}
            </span>
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="track-player rounded-lg p-1">
      <div ref={waveformRef} className="w-full" />
    </div>
  )
}
