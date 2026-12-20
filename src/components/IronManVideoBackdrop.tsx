import React, { useEffect, useRef, useState } from 'react';

export const IRON_MAN_VIDEO_URL = '/assets/aistudio/starkcore_bg_web.mp4';

interface IronManVideoBackdropProps {
  /** 'hero' preserves maximum Iron Man visibility; 'workspace' adds a calmer veil for forms & tables */
  intensity?: 'hero' | 'workspace' | 'auth';
  enabled?: boolean;
}

export const IronManVideoBackdrop: React.FC<IronManVideoBackdropProps> = ({
  intensity = 'workspace',
  enabled = true,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    if (!enabled || videoFailed) return;
    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    video.defaultMuted = true;

    const tryPlay = () => {
      if (!video.paused) return;
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          const resumeOnGesture = () => {
            video.muted = true;
            void video.play().catch(() => {});
            window.removeEventListener('pointerdown', resumeOnGesture);
            window.removeEventListener('keydown', resumeOnGesture);
          };
          window.addEventListener('pointerdown', resumeOnGesture, { once: true, passive: true });
          window.addEventListener('keydown', resumeOnGesture, { once: true, passive: true });
        });
      }
    };

    tryPlay();
  }, [enabled, videoFailed]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black"
    >
      {enabled && !videoFailed && (
        <video
          ref={videoRef}
          src={IRON_MAN_VIDEO_URL}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onCanPlay={(e) => {
            const el = e.currentTarget;
            el.muted = true;
            if (el.paused) {
              void el.play().catch(() => {});
            }
          }}
          onError={() => setVideoFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-[50%_28%] lg:object-contain lg:object-center"
        />
      )}

      {/* Subtle readability overlay preserving full Iron Man helmet & arc-reactor clarity */}
      {intensity === 'hero' ? (
        <>
          <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/15 to-black/45" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/35" />
        </>
      ) : intensity === 'auth' ? (
        <>
          <div className="absolute inset-0 bg-gradient-to-r from-black/35 via-black/12 to-black/78" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30" />
        </>
      ) : (
        <>
          <div className="absolute inset-0 bg-[#04060b]/52" />
          <div className="absolute inset-0 bg-gradient-to-br from-red-950/10 via-transparent to-amber-950/8" />
        </>
      )}

      {/* Subtle ambient metallic HUD scanline */}
      <div className="hud-scan-beam absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent" />
    </div>
  );
};

