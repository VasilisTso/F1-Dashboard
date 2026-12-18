import { Component, Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, OrbitControls, useGLTF } from "@react-three/drei";
import { useReducedMotion } from "motion/react";
import { LuBox, LuRotateCw } from "react-icons/lu";
import { Skeleton } from "./ui";
import { useT } from "../i18n/LanguageContext";

// Interactive 3D car for one regulation era (models: public/models/era-*.glb, see CREDITS.md).
// three.js is heavy: import this component lazily so it only ships with the pages that show it.
//
// Models are built by scripts/build-garage-models.mjs: nose +X, ground y = 0, centred, ~5.5 m long,
// meshopt-compressed (decoder bundled by drei, no CDN). The body material is named `livery` and is
// tinted with `color`; carbon, tyre, rim and metal parts keep their own colours.

const LIVERY = "livery";

// Theme lives on <html data-theme>; follow toggles made anywhere in the app.
const subscribeTheme = (onChange) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
};
const readTheme = () => (document.documentElement.dataset.theme === "light" ? "light" : "dark");
const useHtmlTheme = () => useSyncExternalStore(subscribeTheme, readTheme, () => "dark");

const hasWebGL = () => typeof window !== "undefined" && "WebGLRenderingContext" in window;

function Car({ src, color, onReady }) {
  // No Draco (models use meshopt), meshopt on.
  const { scene } = useGLTF(src, false, true);
  const invalidate = useThree((s) => s.invalidate);

  // Each viewer gets its own copy and its own livery material, so two viewers of one era can differ in colour.
  const { car, livery } = useMemo(() => {
    const car = scene.clone(true);
    let livery = null;
    car.traverse((obj) => {
      if (obj.isMesh && obj.material?.name === LIVERY) {
        livery ??= obj.material.clone();
        obj.material = livery;
      }
    });
    return { car, livery };
  }, [scene]);

  useEffect(() => () => livery?.dispose(), [livery]);

  useEffect(() => {
    livery?.color.set(color);
    invalidate();
  }, [livery, color, invalidate]);

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  return <primitive object={car} />;
}

// Studio lighting built from light panels: no HDR download. Rendered once (frames={1}).
function Studio({ theme }) {
  const light = theme === "light";
  return (
    <>
      <Environment resolution={256} frames={1}>
        <Lightformer intensity={light ? 2.2 : 1.8} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 6, 1]} />
        <Lightformer intensity={1.2} position={[-6, 1.5, 0]} rotation-y={Math.PI / 2} scale={[16, 0.6, 1]} />
        <Lightformer intensity={1.2} position={[6, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[16, 0.6, 1]} />
        <Lightformer intensity={0.8} position={[0, 2, 7]} scale={[10, 1.5, 1]} />
      </Environment>
      <ContactShadows position={[0, -0.01, 0]} scale={10} blur={1.6} far={3} resolution={512} opacity={light ? 0.55 : 0.85} />
    </>
  );
}

function Unavailable({ onRetry, fallbackImage, fallbackAlt }) {
  const t = useT();
  return (
    <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
      {fallbackImage ? (
        <img src={fallbackImage} alt={fallbackAlt ?? ""} className="max-h-[70%] w-auto object-contain" />
      ) : (
        <LuBox className="size-8 text-ink-3" aria-hidden />
      )}
      <div>
        <p className="font-semibold text-ink">{t("garage.viewer.unavailable")}</p>
        <p className="text-sm text-ink-2">{t("garage.viewer.unavailableHint")}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-10 items-center gap-2 rounded-panel border border-line-strong px-4 text-sm font-medium text-ink hover:bg-surface-3 transition-colors duration-150"
        >
          <LuRotateCw className="size-4" aria-hidden />
          {t("garage.viewer.retry")}
        </button>
      )}
    </div>
  );
}

// Model load failures and WebGL context errors land here instead of the page's ErrorBoundary.
class ViewerBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  reset = () => {
    useGLTF.clear(this.props.src);
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) return this.props.fallback(this.reset);
    return this.props.children;
  }
}

/**
 * @param {string}  src            GLB url, e.g. "/models/era-2022.glb"
 * @param {string}  color          body tint (team colour, CSS hex)
 * @param {string}  label          accessible description of the car
 * @param {boolean} autoRotate     slow turntable; ignored for reduced-motion users
 * @param {boolean} zoom           allow wheel/pinch zoom (off by default so the page scrolls over the canvas)
 * @param {string}  fallbackImage  static image shown when 3D is unavailable
 */
export default function CarViewer({
  src,
  color = "#6b7280",
  label,
  autoRotate = false,
  zoom = false,
  fallbackImage,
  className = "",
}) {
  const t = useT();
  const theme = useHtmlTheme();
  const reduceMotion = useReducedMotion();
  const [readySrc, setReadySrc] = useState(null);
  const ready = readySrc === src;
  const spin = autoRotate && !reduceMotion;
  const markReady = useCallback(() => setReadySrc(src), [src]);

  const fallback = (onRetry) => <Unavailable onRetry={onRetry} fallbackImage={fallbackImage} fallbackAlt={label} />;

  return (
    <div className={`relative aspect-[16/10] w-full overflow-hidden ${className}`}>
      {hasWebGL() ? (
        <ViewerBoundary key={src} src={src} fallback={fallback}>
          {!ready && (
            <div role="status" aria-label={t("garage.viewer.loading")} className="absolute inset-0 p-3">
              <Skeleton className="size-full" />
            </div>
          )}
          {/* The canvas reads as one picture to assistive tech; the fallback and its button stay outside it. */}
          <div role="img" aria-label={label} className="absolute inset-0">
            <Canvas
              frameloop={spin ? "always" : "demand"}
              dpr={[1, 2]}
              camera={{ position: [5.4, 2.3, 6.2], fov: 30, near: 0.1, far: 100 }}
              gl={{ antialias: true, alpha: true }}
              className={`transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`}
            >
              <Suspense fallback={null}>
                <Car src={src} color={color} onReady={markReady} />
                <Studio theme={theme} />
              </Suspense>
              <OrbitControls
                makeDefault
                target={[0, 0.35, 0]}
                enablePan={false}
                enableZoom={zoom}
                minDistance={4}
                maxDistance={11}
                minPolarAngle={0.15}
                maxPolarAngle={Math.PI / 2 - 0.05}
                autoRotate={spin}
                autoRotateSpeed={0.6}
                enableDamping={false}
              />
            </Canvas>
          </div>
        </ViewerBoundary>
      ) : (
        fallback(null)
      )}
    </div>
  );
}
