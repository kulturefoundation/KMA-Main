import React, { useEffect, useRef, useState } from 'react';
import useAudioStore from '../stores/audioStore';
import { get, post } from '@rails/request.js';
import { cn } from "@/lib/utils"
import { motion, AnimatePresence } from "framer-motion"
import { Link } from "react-router-dom";
import {
  Heart,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Disc3
} from "lucide-react"
import PlayerQueueSheet from "./player_queue_sheet"
import useTrackLikeAction from "@/hooks/useTrackLikeAction"
import TrackPreviewBadge from "./tracks/TrackPreviewBadge"
import { resumePlayerAudio } from "@/lib/player-audio"
import { KmaEqualizer, KMA_EASE } from "./kma/KmaMotion"

const ProgressBar = ({ progress, duration, currentTime, onSeek, formatTime }) => (
  <div className="flex w-full items-center gap-3">
    <span className="w-10 text-right font-mono text-[11px] tabular-nums text-[var(--kma-ink-muted)]">
      {formatTime(currentTime)}
    </span>
    <div
      role="slider"
      tabIndex={0}
      aria-label="Seek audio position"
      aria-valuemin={0}
      aria-valuemax={Math.floor(duration || 0)}
      aria-valuenow={Math.floor(currentTime || 0)}
      className="group relative flex-1 cursor-pointer py-2"
      onClick={onSeek}
    >
      <div className="h-[2px] w-full overflow-hidden rounded-full bg-[var(--kma-line-strong)] transition-all duration-200 group-hover:h-[3px]">
        <div
          className="h-full bg-gradient-to-r from-[var(--kma-brass)] to-[var(--kma-brass-strong)] transition-[width] duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div
        className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--kma-brass-strong)] opacity-0 shadow-sm transition-opacity duration-200 group-hover:opacity-100"
        style={{ left: `${progress}%` }}
      />
    </div>
    <span className="w-10 font-mono text-[11px] tabular-nums text-[var(--kma-ink-muted)]">
      {formatTime(duration)}
    </span>
  </div>
);

const VolumeControl = ({ volume, isMuted, onVolumeChange, onToggleMute }) => (
  <div className="flex items-center gap-2">
    <button
      type="button"
      onClick={onToggleMute}
      aria-label={isMuted ? "Unmute audio" : "Mute audio"}
      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--kma-ink-secondary)] transition-colors hover:bg-[var(--kma-surface-raised)] hover:text-[var(--kma-ink)]"
    >
      {!isMuted ? <Volume2 size={17} strokeWidth={1.75} /> : <VolumeX size={17} strokeWidth={1.75} />}
    </button>
    <div className="group relative w-24">
      <input
        type="range"
        aria-label="Volume"
        className="h-[2px] w-full cursor-pointer appearance-none rounded-full bg-[var(--kma-line-strong)] [&::-webkit-slider-thumb]:h-2.5 [&::-webkit-slider-thumb]:w-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--kma-brass)] [&::-webkit-slider-thumb]:opacity-0 group-hover:[&::-webkit-slider-thumb]:opacity-100"
        min="0"
        max="1"
        step="0.05"
        value={volume}
        onChange={onVolumeChange}
      />
      <div
        className="pointer-events-none absolute left-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-[var(--kma-brass)]"
        style={{ width: `${volume * 100}%` }}
      />
    </div>
  </div>
);

const TrackInfo = ({ playerData, onToggleLike, isLiking, isPlaying }) => {
  const track = playerData?.track
  const isLiked = Boolean(track?.like_id || track?.liked_by_current_user)

  return (
    <div className="flex min-w-0 items-center gap-3.5">
      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border border-[var(--kma-line)] bg-[var(--kma-surface-raised)] sm:h-[52px] sm:w-[52px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={track?.id || "empty"}
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.35, ease: KMA_EASE }}
            className="h-full w-full"
          >
            {track?.artwork_url ? (
              <img
                alt={I18n.t("audio_player.cover_art_alt", { title: track.title })}
                className="h-full w-full object-cover"
                src={track.artwork_url}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[var(--kma-ink-muted)]">
                <Disc3 className="h-5 w-5 opacity-60" strokeWidth={1.5} />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex min-w-0 items-center gap-2.5">
        <div className="min-w-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={track?.id || "empty-meta"}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.28, ease: KMA_EASE }}
              className="min-w-0"
            >
              <div className="flex items-center gap-2">
                <Link
                  to={track?.url || "#"}
                  className="truncate text-sm font-medium text-[var(--kma-ink)] transition-colors hover:text-[var(--kma-brass)]"
                  data-turbo-frame="_top"
                >
                  {track?.title || "Loading track…"}
                </Link>
                {track?.id && (
                  <KmaEqualizer
                    active={isPlaying}
                    className="hidden h-3 shrink-0 sm:inline-flex"
                  />
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-2 truncate text-xs text-[var(--kma-ink-muted)]">
                <Link
                  to={track?.user_url || "#"}
                  className="truncate transition-colors hover:text-[var(--kma-ink-secondary)]"
                  data-turbo-frame="_top"
                >
                  {track?.artist_name || track?.user_username || ""}
                </Link>
              </div>
              <TrackPreviewBadge track={track} compact className="mt-1 text-[10px]" />
            </motion.div>
          </AnimatePresence>
        </div>

        {track?.id && (
          <button
            type="button"
            onClick={onToggleLike}
            disabled={isLiking}
            aria-label={isLiked ? I18n.t("audio_player.unlike") : I18n.t("audio_player.like")}
            title={isLiked ? I18n.t("audio_player.unlike") : I18n.t("audio_player.like")}
            className={cn(
              "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors",
              isLiked
                ? "border-[var(--kma-brass)]/50 bg-[var(--kma-brass-soft)] text-[var(--kma-brass)]"
                : "border-[var(--kma-line)] text-[var(--kma-ink-muted)] hover:border-[var(--kma-line-strong)] hover:text-[var(--kma-ink)]",
              isLiking && "cursor-wait opacity-70"
            )}
          >
            <Heart className={cn("h-3.5 w-3.5", isLiked && "fill-current")} />
          </button>
        )}
      </div>
    </div>
  )
};

const PlaybackControls = ({ onPrevious, onPlayPause, onNext, isPlaying }) => (
  <div className="flex items-center justify-center gap-2 text-[var(--kma-ink)] sm:gap-4">
    <button
      type="button"
      onClick={onPrevious}
      aria-label="Previous track"
      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--kma-ink-secondary)] transition-colors hover:bg-[var(--kma-surface-raised)] hover:text-[var(--kma-ink)]"
    >
      <SkipBack size={18} strokeWidth={1.75} />
    </button>

    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      onClick={onPlayPause}
      aria-label={isPlaying ? "Pause playback" : "Resume playback"}
      className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--kma-brass)] text-[var(--kma-brass-ink)] shadow-sm transition-colors hover:bg-[var(--kma-brass-strong)] sm:h-11 sm:w-11"
    >
      {!isPlaying ? (
        <Play size={18} className="translate-x-[1px] fill-current" />
      ) : (
        <Pause size={18} className="fill-current" />
      )}
    </motion.button>

    <button
      type="button"
      onClick={onNext}
      aria-label="Next track"
      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--kma-ink-secondary)] transition-colors hover:bg-[var(--kma-surface-raised)] hover:text-[var(--kma-ink)]"
    >
      <SkipForward size={18} strokeWidth={1.75} />
    </button>
  </div>
);

export default function AudioPlayer({ id }) {
  const audioRef = useRef(null);
  const registerAudio = React.useCallback((audio) => {
    const previousAudio = audioRef.current;
    audioRef.current = audio;
    if (audio || useAudioStore.getState().audioElement === previousAudio) {
      useAudioStore.getState().setAudioElement(audio);
    }
  }, []);
  const previousVolumeRef = useRef(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasHalfwayEventFired, setHasHalfwayEventFired] = useState(false);
  const firedEventsRef = useRef({ trackId: null, start: false, s30: false, complete: false });
  const debounceTimeoutRef = useRef(null);
  const { isPending: isLiking, toggleLike } = useTrackLikeAction()
  const currentTrackId = useAudioStore((state) => state.currentTrackId);
  const currentTrackMeta = useAudioStore((state) => state.currentTrackMeta);
  const isPlaying = useAudioStore((state) => state.isPlaying);
  const volume = useAudioStore((state) => state.volume);
  const playNext = useAudioStore((state) => state.playNext);
  const playPrevious = useAudioStore((state) => state.playPrevious);
  const setCurrentTrackMeta = useAudioStore((state) => state.setCurrentTrackMeta);
  const setStoredVolume = useAudioStore((state) => state.setVolume);
  const [playerData, setPlayerData] = useState(null);
  const [failedAudioUrl, setFailedAudioUrl] = useState(null);
  const audioUrl = playerData?.track?.audio_url;
  const playbackUrl = audioUrl && failedAudioUrl === audioUrl
    ? playerData?.track?.audio_proxy_url || audioUrl
    : audioUrl;
  const activeTrackId = currentTrackId ?? id;
  const isMuted = volume === 0;

  const patchCurrentTrack = (patch) => {
    setPlayerData((previousData) => {
      if (!previousData?.track) return previousData

      return {
        ...previousData,
        track: {
          ...previousData.track,
          ...patch,
        },
      }
    })

    useAudioStore.setState((state) => {
      if (!state.currentTrackMeta) return state

      return {
        currentTrackMeta: {
          ...state.currentTrackMeta,
          ...patch,
        },
      }
    })
  }

  useEffect(() => {
    const fetchAndPlayTrack = async () => {
      if (!activeTrackId) {
        setPlayerData(null);
        setCurrentTrackMeta(null);
        setCurrentTime(0);
        setDuration(0);
        useAudioStore.setState({ currentTime: 0, duration: 0 });
        return;
      }

      setHasHalfwayEventFired(false);
      firedEventsRef.current = { trackId: activeTrackId, start: false, s30: false, complete: false };
      setCurrentTime(0);
      setDuration(0);
      useAudioStore.setState({ currentTime: 0, duration: 0 });

      try {
        const response = await get(`/player.json?id=${activeTrackId}`, {
          responseKind: "json"
        });

        if (response.ok) {
          const data = await response.json;
          setPlayerData(data);
          setCurrentTrackMeta(data.track || null);
        }
      } catch (error) {
        console.error('Error loading track:', error);
        useAudioStore.setState({ isPlaying: false });
      }
    };

    fetchAndPlayTrack();
  }, [activeTrackId, setCurrentTrackMeta]);

  const handleToggleLike = async () => {
    await toggleLike({
      track: playerData?.track,
      onPatch: patchCurrentTrack,
    })
  }

  useEffect(() => {
    if (volume > 0) {
      previousVolumeRef.current = volume;
    }
  }, [volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.volume = volume;
    audio.muted = isMuted;
  }, [volume, isMuted, playbackUrl]);

  useEffect(() => {
    if (isPlaying) {
      if (
        !playerData?.track?.audio_url ||
        `${playerData.track.id}` !== `${activeTrackId}`
      ) return;

      setTimeout(() => {
        playAudio();
      }, 100);
    } else {
      audioRef.current?.pause();
    }
  }, [activeTrackId, isPlaying, playerData?.track?.audio_url, playerData?.track?.id]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      const nextCurrentTime = audio.currentTime || 0;
      const nextDuration = audio.duration || 0;
      const percent = nextDuration > 0 ? (nextCurrentTime / nextDuration) * 100 : 0;

      setCurrentTime(nextCurrentTime);
      useAudioStore.setState({ currentTime: nextCurrentTime });
      if (nextCurrentTime >= 30 && !firedEventsRef.current.s30 && activeTrackId) {
        firedEventsRef.current.s30 = true;
        emitListeningEvent(activeTrackId, "play_30s");
      }
      checkHalfwayEvent(percent);
      dispatchAudioProgressEvent(nextCurrentTime, percent);
    };

    const handleLoadedMetadata = () => {
      const nextDuration = audio.duration || 0;
      setDuration(nextDuration);
      useAudioStore.setState({ duration: nextDuration });
    };

    const handleLoadedData = () => {
      audio.volume = volume;
      audio.muted = volume === 0;

      if (!useAudioStore.getState().isPlaying) return;

      playAudio();
    };

    const handleEnded = () => {
      if (activeTrackId && !firedEventsRef.current.complete) {
        firedEventsRef.current.complete = true;
        emitListeningEvent(activeTrackId, "play_complete");
      }
      setHasHalfwayEventFired(false);
      handleNextSong();
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("loadeddata", handleLoadedData);
    audio.addEventListener("ended", handleEnded);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("loadeddata", handleLoadedData);
      audio.removeEventListener("ended", handleEnded);
    };
  }, [activeTrackId, volume, playbackUrl, playerData?.track?.id]);

  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs < 10 ? "0" : ""}${secs}`;
  };

  const checkHalfwayEvent = (percent) => {
    if (percent >= 30 && !hasHalfwayEventFired) {
      console.log("Setting halfway event");
      setHasHalfwayEventFired(true);
    }
  };

  useEffect(() => {
    if (hasHalfwayEventFired && activeTrackId) {
      console.log("Tracking event after state update");
      trackEvent(activeTrackId);
    }
  }, [hasHalfwayEventFired, activeTrackId]);

  const emitListeningEvent = async (trackId, eventType) => {
    try {
      await post('/api/listening-events', {
        responseKind: 'json',
        body: JSON.stringify({ track_id: trackId, event_type: eventType }),
      });
    } catch {
      // Listening telemetry failures must never interrupt playback.
    }
  };

  const trackEvent = async (trackId) => {
    if (firedEventsRef.current.trackId === trackId && firedEventsRef.current.start) return;
    firedEventsRef.current.trackId = trackId;
    firedEventsRef.current.start = true;
    await emitListeningEvent(trackId, "play_start");
  };

  const dispatchAudioProgressEvent = (currentTime, percent) => {
    if (!activeTrackId) return;

    const ev = new CustomEvent(`audio-process-${activeTrackId}`, {
      detail: {
        position: currentTime,
        percent: parseFloat(percent.toFixed(2)) / 100
      }
    });
    document.dispatchEvent(ev);
  };

  const handlePlayPause = () => {
    if (!audioRef.current || !activeTrackId) return;

    if (audioRef.current.paused) {
      useAudioStore.getState().play(activeTrackId);
    } else {
      useAudioStore.getState().pause();
    }
  };

  const handleVolumeChange = (e) => {
    const newVolume = parseFloat(e.target.value);
    setStoredVolume(newVolume);
  };

  const handleToggleMute = () => {
    if (volume > 0) {
      setStoredVolume(0);
    } else {
      setStoredVolume(previousVolumeRef.current > 0 ? previousVolumeRef.current : 1);
    }
  };

  const handleSeek = (e) => {
    if (!audioRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rawPercent = (e.clientX - rect.left) / rect.width;
    const percent = Math.min(Math.max(rawPercent, 0), 1);
    audioRef.current.currentTime = percent * audioRef.current.duration;
  };

  const updateSeek = (event) => {
    const { position } = event.detail;
    if (position !== undefined && !isNaN(position) && audioRef.current) {
      audioRef.current.currentTime = position;
      setCurrentTime(position);
      useAudioStore.setState({ currentTime: position });
    }
  };

  useEffect(() => {
    if (!activeTrackId) return;

    const eventName = `audio-process-mouseup-${activeTrackId}`;
    document.addEventListener(eventName, updateSeek);

    return () => {
      document.removeEventListener(eventName, updateSeek);
    };
  }, [activeTrackId]);

  const stopAudio = () => {
    if (!audioRef.current) return;
    audioRef.current.pause();
    audioRef.current.currentTime = 0;
    useAudioStore.setState({ isPlaying: false });
  };

  const playAudio = async () => {
    if (
      !audioRef.current ||
      !playerData?.track?.audio_url ||
      `${playerData.track.id}` !== `${activeTrackId}`
    ) return;

    try {
      resumePlayerAudio(audioRef.current);
      const playPromise = audioRef.current.play();
      if (playPromise !== undefined) {
        await playPromise;
        useAudioStore.setState({ isPlaying: true });
        if (activeTrackId && (firedEventsRef.current.trackId !== activeTrackId || !firedEventsRef.current.start)) {
          trackEvent(activeTrackId);
        }
      }
    } catch (error) {
      // A source change (including the CORS fallback) cancels a pending play.
      if (error.name === "AbortError") return;
      if (audioRef.current?.error && audioUrl && failedAudioUrl !== audioUrl && playerData?.track?.audio_proxy_url) {
        setFailedAudioUrl(audioUrl);
        return;
      }
      console.error("Error playing audio:", error);
      useAudioStore.setState({ isPlaying: false });
    }
  };

  const handleNextSong = () => {
    debounce(() => {
      stopAudio();
      setHasHalfwayEventFired(false);
      playNext();
    }, 200);
  };

  const handlePrevSong = () => {
    debounce(() => {
      stopAudio();
      setHasHalfwayEventFired(false);
      playPrevious();
    }, 200);
  };

  const debounce = (func, delay) => {
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }
    debounceTimeoutRef.current = setTimeout(func, delay);
  };

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;

    const mediaSession = navigator.mediaSession;

    if (!currentTrackMeta || typeof MediaMetadata === "undefined") {
      mediaSession.metadata = null;
      mediaSession.playbackState = "none";
      return;
    }

    const artwork = [
      currentTrackMeta.artwork_urls?.small && { src: currentTrackMeta.artwork_urls.small, sizes: "96x96" },
      currentTrackMeta.artwork_urls?.medium && { src: currentTrackMeta.artwork_urls.medium, sizes: "256x256" },
      currentTrackMeta.artwork_urls?.large && { src: currentTrackMeta.artwork_urls.large, sizes: "512x512" },
      currentTrackMeta.artwork_urls?.original && { src: currentTrackMeta.artwork_urls.original, sizes: "1024x1024" },
    ].filter(Boolean);

    mediaSession.metadata = new MediaMetadata({
      title: currentTrackMeta.title,
      artist: currentTrackMeta.artist_name || currentTrackMeta.user_username || "",
      album: currentTrackMeta.album_title || window.ENV?.APP_NAME || "KMA Heritage Sounds",
      artwork,
    });
  }, [currentTrackMeta]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;

    navigator.mediaSession.playbackState = activeTrackId
      ? (isPlaying ? "playing" : "paused")
      : "none";
  }, [activeTrackId, isPlaying]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;

    const mediaSession = navigator.mediaSession;
    const setHandler = (action, handler) => {
      try {
        mediaSession.setActionHandler(action, handler);
      } catch (error) {}
    };

    setHandler("play", () => {
      if (!activeTrackId) return;
      useAudioStore.getState().setIsPlaying(true);
    });

    setHandler("pause", () => {
      useAudioStore.getState().pause();
    });

    setHandler("previoustrack", () => {
      handlePrevSong();
    });

    setHandler("nexttrack", () => {
      handleNextSong();
    });

    setHandler("seekto", (details) => {
      if (!audioRef.current || typeof details.seekTime !== "number") return;

      audioRef.current.currentTime = details.seekTime;
      setCurrentTime(details.seekTime);
      useAudioStore.setState({ currentTime: details.seekTime });
    });

    setHandler("seekbackward", (details) => {
      if (!audioRef.current) return;

      const offset = details?.seekOffset || 10;
      const nextTime = Math.max((audioRef.current.currentTime || 0) - offset, 0);
      audioRef.current.currentTime = nextTime;
      setCurrentTime(nextTime);
      useAudioStore.setState({ currentTime: nextTime });
    });

    setHandler("seekforward", (details) => {
      if (!audioRef.current) return;

      const offset = details?.seekOffset || 10;
      const nextTime = Math.min((audioRef.current.currentTime || 0) + offset, duration || audioRef.current.duration || 0);
      audioRef.current.currentTime = nextTime;
      setCurrentTime(nextTime);
      useAudioStore.setState({ currentTime: nextTime });
    });

    return () => {
      ["play", "pause", "previoustrack", "nexttrack", "seekto", "seekbackward", "seekforward"].forEach((action) => {
        try {
          mediaSession.setActionHandler(action, null);
        } catch (error) {}
      });
    };
  }, [activeTrackId, duration]);

  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !("mediaSession" in navigator) ||
      typeof navigator.mediaSession.setPositionState !== "function" ||
      !duration
    ) {
      return;
    }

    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: audioRef.current?.playbackRate || 1,
        position: Math.min(currentTime, duration),
      });
    } catch (error) {}
  }, [currentTime, duration, currentTrackMeta?.id]);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <motion.div
      initial={{ y: 96, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.4, ease: KMA_EASE }}
      data-flat-surface="background"
      role="region"
      aria-label="Now playing audio controls"
      className={cn(
        "fixed bottom-0 left-0 right-0 z-50 border-t border-[var(--kma-line-strong)] bg-[var(--kma-overlay)] text-[var(--kma-ink)] backdrop-blur-2xl backdrop-saturate-150",
        "shadow-[0_-10px_36px_rgba(0,0,0,0.32)]"
      )}
    >
      {/* Mobile progress edge line */}
      <div className="h-[2px] w-full bg-[var(--kma-line)] sm:hidden">
        <div
          className="h-full bg-[var(--kma-brass)] transition-[width] duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Mobile View */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:hidden">
        <TrackInfo
          playerData={playerData}
          onToggleLike={handleToggleLike}
          isLiking={isLiking}
          isPlaying={isPlaying}
        />
        <PlaybackControls
          onPrevious={handlePrevSong}
          onPlayPause={handlePlayPause}
          onNext={handleNextSong}
          isPlaying={isPlaying}
        />
      </div>

      {/* Desktop View */}
      <div className="hidden sm:block">
        <div className="mx-auto grid max-w-7xl grid-cols-12 items-center gap-4 px-6 py-3.5 lg:px-8">
          <div className="col-span-4 min-w-0">
            <TrackInfo
              playerData={playerData}
              onToggleLike={handleToggleLike}
              isLiking={isLiking}
              isPlaying={isPlaying}
            />
          </div>

          <div className="col-span-5 flex flex-col items-center gap-1.5">
            <PlaybackControls
              onPrevious={handlePrevSong}
              onPlayPause={handlePlayPause}
              onNext={handleNextSong}
              isPlaying={isPlaying}
            />
            <ProgressBar
              progress={progress}
              duration={duration}
              currentTime={currentTime}
              onSeek={handleSeek}
              formatTime={formatTime}
            />
          </div>

          <div className="col-span-3 flex items-center justify-end gap-3">
            <VolumeControl
              volume={volume}
              isMuted={isMuted}
              onVolumeChange={handleVolumeChange}
              onToggleMute={handleToggleMute}
            />

            <PlayerQueueSheet triggerClassName="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--kma-ink-secondary)] hover:bg-[var(--kma-surface-raised)] hover:text-[var(--kma-ink)] transition-colors" />
          </div>
        </div>
      </div>

      <audio
        ref={registerAudio}
        crossOrigin="anonymous"
        src={playbackUrl}
        onError={() => {
          // Storage without CORS can still play and be analysed via Rails.
          // Retry once per URL, leaving the normal CDN path as the default.
          if (audioUrl && failedAudioUrl !== audioUrl && playerData?.track?.audio_proxy_url) {
            setFailedAudioUrl(audioUrl);
          }
        }}
        data-track-id={id}
        id="audioElement"
      />
    </motion.div>
  );
}
