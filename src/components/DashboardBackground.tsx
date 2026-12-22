import { useEffect, useState } from 'react';
import { useAlbumArt } from '@/contexts/AlbumArtContext';
import { useTvMode } from '@/contexts/TvModeContext';
import { useTvEntranceDone } from '@/lib/tv-entrance';
import steelBackground from '@/assets/tv-logo-steel-top.jpg.asset.json';

export function DashboardBackground() {
  const { visibleBgUrl: albumBgUrl } = useAlbumArt();
  const { isTvMode } = useTvMode();
  const entranceDone = useTvEntranceDone();
  // TV: stålbilden ligger ensam tills startentrén är klar.
  const visibleBgUrl = isTvMode && !entranceDone ? null : albumBgUrl;
  const backgroundUrl = visibleBgUrl || steelBackground.url;
  const [layers, setLayers] = useState<{ prev: string | null; cur: string }>({ prev: null, cur: backgroundUrl });

  useEffect(() => {
    setLayers(l => (l.cur === backgroundUrl ? l : { prev: l.cur, cur: backgroundUrl }));
  }, [backgroundUrl]);

  const layerStyle = (url: string) => ({
    backgroundImage: `url(${url})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center center',
  });

  return (
    <div className="absolute inset-0 pointer-events-none">
      <div className="absolute inset-0" style={layerStyle(steelBackground.url)} />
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
