import GiftovateBandApp from '@/components/band/GiftovateBandApp';
import PageTransition from '@/components/layout/PageTransition';

export default function GiftovateBand() {
  return (
    <PageTransition>
      <div className="min-h-[100dvh] w-full max-w-[100vw] overflow-x-clip">
        <GiftovateBandApp />
      </div>
    </PageTransition>
  );
}
