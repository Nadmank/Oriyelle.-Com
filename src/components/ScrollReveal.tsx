import {useEffect, useRef, useState, type ReactNode} from 'react';

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}

/**
 * Reliable, smooth fade-up reveal triggered as elements clearly enter the viewport.
 * Includes a lightweight scroll/rect fallback so elements always animate reliably
 * across mobile browsers and embedded frames and never get stuck hidden.
 */
export function ScrollReveal({
  children,
  className = '',
  delayMs = 0,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reveal = () => setVisible(true);

    const checkInView = () => {
      const rect = el.getBoundingClientRect();
      const viewH =
        window.innerHeight || document.documentElement.clientHeight || 800;
      // Trigger once the element's top enters the lower ~88% of the viewport
      // (or if it is already above the viewport on deep anchor jump / fast scroll).
      if (rect.top <= viewH * 0.9 && rect.bottom >= 0) {
        reveal();
        return true;
      }
      if (rect.bottom < 0) {
        reveal();
        return true;
      }
      return false;
    };

    if (typeof window === 'undefined') {
      reveal();
      return;
    }

    // Immediate check on mount (handles elements already visible on load)
    const rafId = window.requestAnimationFrame(() => {
      checkInView();
    });

    if (typeof IntersectionObserver === 'undefined') {
      const handleFallbackScroll = () => {
        if (checkInView()) {
          window.removeEventListener('scroll', handleFallbackScroll);
        }
      };
      window.addEventListener('scroll', handleFallbackScroll, {passive: true});
      window.addEventListener('resize', handleFallbackScroll, {passive: true});
      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('scroll', handleFallbackScroll);
        window.removeEventListener('resize', handleFallbackScroll);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
            reveal();
            observer.disconnect();
            break;
          }
        }
      },
      {threshold: 0.04, rootMargin: '0px 0px -48px 0px'},
    );

    observer.observe(el);

    const handleScroll = () => {
      if (checkInView()) {
        observer.disconnect();
        window.removeEventListener('scroll', handleScroll);
      }
    };

    window.addEventListener('scroll', handleScroll, {passive: true});
    window.addEventListener('resize', handleScroll, {passive: true});

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, []);

  return (
    <div
      ref={ref}
      style={
        delayMs > 0 ? {transitionDelay: `${delayMs}ms`} : undefined
      }
      className={`will-change-[opacity,transform] transition-[opacity,transform] duration-[650ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-[20px]'
      } ${className}`}
    >
      {children}
    </div>
  );
}
