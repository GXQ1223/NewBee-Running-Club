import { useEffect, useState } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function getPrefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(REDUCED_MOTION_QUERY).matches
  );
}

function getDocumentHidden() {
  return typeof document !== 'undefined' && document.hidden;
}

/**
 * Advances a rotating index while respecting the conditions under which
 * auto-updating content should stop: a manual pause, hover, keyboard focus
 * within the rotating region, a hidden tab, or prefers-reduced-motion.
 *
 * Spread `rotationHandlers` onto the rotating region. `isHovered` is also
 * returned so callers can keep their existing hover styling in sync.
 */
export function useAutoRotation({ itemCount, setIndex, manuallyPaused = false, intervalMs = 5000 }) {
  const [isHovered, setIsHovered] = useState(false);
  const [hasFocusWithin, setHasFocusWithin] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(getPrefersReducedMotion);
  const [documentHidden, setDocumentHidden] = useState(getDocumentHidden);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;

    const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    const handleChange = (event) => setPrefersReducedMotion(event.matches);
    setPrefersReducedMotion(mediaQuery.matches);

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => setDocumentHidden(getDocumentHidden());
    handleVisibilityChange();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const isPaused =
    manuallyPaused || isHovered || hasFocusWithin || prefersReducedMotion || documentHidden;

  useEffect(() => {
    if (itemCount <= 1 || isPaused) return undefined;

    const interval = setInterval(() => {
      setIndex((previousIndex) => (previousIndex + 1) % itemCount);
    }, intervalMs);
    return () => clearInterval(interval);
  }, [intervalMs, isPaused, itemCount, setIndex]);

  const rotationHandlers = {
    onMouseEnter: () => setIsHovered(true),
    onMouseLeave: () => setIsHovered(false),
    onFocus: () => setHasFocusWithin(true),
    onBlur: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        setHasFocusWithin(false);
      }
    },
  };

  return { isHovered, rotationHandlers };
}

export default useAutoRotation;
