import { useEffect, useRef, useState } from 'react';
import { useAlbumArt } from '@/contexts/AlbumArtContext';
import { useTvMode } from '@/contexts/TvModeContext';
import { useMotionLocked } from '@/lib/motion-lock';
import bubbleVideo from '@/assets/tv-bubbles-loop.mp4.asset.json';
import bubblePoster from '@/assets/tv-bubbles-poster.jpg.asset.json';

const BUBBLE_PLAYBACK_RATE = 0.5;

export function DashboardBackground() {
  const { visibleBgUrl } = useAlbumArt();
  const { isTvMode } = useTvMode();
  const motionLocked = useMotionLocked();
  const videoRef = useRef<HTMLVideoElement>(null);
  const backgroundUrl = visibleBgUrl || bubblePoster.url;
  const [layers, setLayers] = useState<{ prev: string | null; cur: string }>({ prev: null, cur: backgroundUrl });

  useEffect(() => {
    setLayers(l => (l.cur === backgroundUrl ? l : { prev: l.cur, cur: backgroundUrl }));
  }, [backgroundUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (visibleBgUrl || motionLocked) video.pause();
    else {
      video.playbackRate = BUBBLE_PLAYBACK_RATE;
      void video.play().catch(() => {});
    }
  }, [visibleBgUrl, motionLocked, isTvMode]);

  const layerStyle = (url: string) => ({
    backgroundImage: `url(${url})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center center',
  });

  return (
    <div className="absolute inset-0 pointer-events-none">
      {isTvMode ? <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full object-cover"
        src={bubbleVideo.url}
        poster={bubblePoster.url}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        onLoadedMetadata={e => { e.currentTarget.playbackRate = BUBBLE_PLAYBACK_RATE; }}
        onPlay={e => { e.currentTarget.playbackRate = BUBBLE_PLAYBACK_RATE; }}
        data-testid="dashboard-background-video"
      /> : <div className="absolute inset-0" style={layerStyle(bubblePoster.url)} />}
      <div className="absolute inset-0" style={{ backgroundColor: 'hsl(0 0% 0% / 0.35)' }} />
      {layers.prev && <div className="absolute inset-0" style={layerStyle(layers.prev)} />}
      {(visibleBgUrl || layers.prev) && (
        <div
          key={layers.cur}
          className="absolute inset-0 dashboard-background-layer"
          style={{ ...layerStyle(layers.cur), animation: layers.prev ? 'bg-fade-in 0.8s ease-out both' : undefined }}
          onAnimationEnd={() => setLayers(l => (l.prev ? { prev: null, cur: l.cur } : l))}
        />
      )}
    </div>
  );
}
