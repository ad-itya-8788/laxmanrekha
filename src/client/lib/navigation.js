import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';

// Delayed route loading state. The short delay avoids flashing a skeleton for
// instant (prefetched/cached) visits while still giving feedback on slow ones.
export function useRouteLoading(delay = 150) {
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let timer = null;
    const clear = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const offStart = router.on('start', () => {
      clear();
      timer = setTimeout(() => setLoading(true), delay);
    });
    const offFinish = router.on('finish', () => {
      clear();
      setLoading(false);
    });
    const offError = router.on('error', () => {
      clear();
      setLoading(false);
    });
    return () => {
      clear();
      offStart?.();
      offFinish?.();
      offError?.();
    };
  }, [delay]);
  return loading;
}

export function scrollToId(id) {
  const target = document.getElementById(id);
  if (!target) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}
