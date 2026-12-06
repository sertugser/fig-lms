import { useEffect, useRef, useState } from 'react';
import { stageMedia, type StageMedia } from '../stage-media';
import { stageVideo } from '../stage-video';
import { useTheme } from '../theme/theme-context';
import { t } from '../i18n';
import { StageSlogan } from './stage-slogan';

const stageName = () => t('login.stageName');
const WIDE = '(min-width: 900px)';
const CALM = '(prefers-reduced-motion: reduce)';

const current = (): StageMedia => stageMedia(window.matchMedia(WIDE).matches, window.matchMedia(CALM).matches);

function useStageMedia(): StageMedia {
  const [media, setMedia] = useState(current);
  useEffect(() => {
    const queries = [window.matchMedia(WIDE), window.matchMedia(CALM)];
    const follow = () => setMedia(current());
    queries.forEach((query) => query.addEventListener('change', follow));
    return () => queries.forEach((query) => query.removeEventListener('change', follow));
  }, []);
  return media;
}

export function DeviceStage() {
  const media = useStageMedia();
  const { appearance } = useTheme();
  const video = stageVideo(appearance.theme, appearance.seed);
  return (
    <section className="stage" aria-labelledby="stage-title" data-video={video}>
      <StageSlogan />
      {media === 'video' && <Film key={video} name={video} />}
      {media === 'still' && (
        <div className="stage-media">
          <img src={`/showcase/${video}.webp`} alt={stageName()} width="1440" height="810" />
        </div>
      )}
    </section>
  );
}

export function Film({ name }: { name: string }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!video.current) return;
    video.current.muted = true;
    video.current.play().catch(() => {});
  }, []);
  return (
    <div className="stage-media">
      <video
        ref={video}
        src={`/showcase/${name}.mp4`}
        poster={`/showcase/${name}.webp`}
        width="1440"
        height="810"
        muted
        loop
        playsInline
        preload="auto"
        disablePictureInPicture
        aria-label={stageName()}
      />
    </div>
  );
}
