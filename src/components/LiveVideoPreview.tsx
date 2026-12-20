import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import defaultGaneshPortrait from '../assets/images/vedic_ganesh_centerpiece_1797644754800.jpg';
import hanumanPortrait from '../assets/images/deity_hanuman_ji_1797657950082.jpg';
import laxmiPortrait from '../assets/images/deity_laxmi_mata_1797657950327.jpg';
import vishnuPortrait from '../assets/images/deity_vishnu_ji_1797657951869.jpg';
import brahmaPortrait from '../assets/images/deity_brahma_ji_1797657951945.jpg';
import sheraWaliPortrait from '../assets/images/deity_shera_wali_mata_1797657954276.jpg';
import cosmicTempleBackdrop from '../assets/images/vedic_broadcast_stage_bg_1797646330862.jpg';
import lightTempleBackdrop from '../assets/images/vedic_light_temple_stage_bg_1797657954077.jpg';
import marbleLotusDawnBackdrop from '../assets/images/bg_marble_lotus_dawn_1797683918202.jpg';
import sandstoneMandirArchBackdrop from '../assets/images/bg_sandstone_mandir_arch_1797683917371.jpg';
import rosePalaceCourtyardBackdrop from '../assets/images/bg_rose_palace_courtyard_1797683919561.jpg';
import emeraldGardenPavilionBackdrop from '../assets/images/bg_emerald_garden_pavilion_1797683919852.jpg';
import cosmicTempleLegacyBackdrop from '../assets/images/vedic_cosmic_temple_bg_1797644756025.jpg';
import celestialBackdrop from '../assets/images/vedic_celestial_backdrop_1797568323160.jpg';
import crimsonVelvetSanctumBackdrop from '../assets/images/bg_crimson_velvet_sanctum_1797683919726.jpg';
import himalayanTwilightCosmosBackdrop from '../assets/images/bg_himalayan_twilight_cosmos_1797683919995.jpg';
import rashiChakraWheelImg from '../assets/images/vedic_rashi_chakra_wheel_1797648442050.jpg';
import goldFoilBannerImg from '../assets/images/vedic_gold_foil_banner_1797648441837.jpg';
import glowingBrassDiyaImg from '../assets/images/vedic_gold_diya_lamp_1797646330958.jpg';
import emblemMesh from '../assets/images/zodiac_3d_mesh_1797648442404.jpg';
import emblemVrishabh from '../assets/images/zodiac_3d_vrishabh_1797648442945.jpg';
import emblemMithun from '../assets/images/zodiac_3d_mithun_1797648467132.jpg';
import emblemKark from '../assets/images/zodiac_3d_kark_1797648443562.jpg';
import emblemSingh from '../assets/images/zodiac_3d_singh_1797648467927.jpg';
import emblemKanya from '../assets/images/zodiac_3d_kanya_1797648466933.jpg';
import emblemTula from '../assets/images/zodiac_3d_tula_1797648468307.jpg';
import emblemVrishchik from '../assets/images/zodiac_3d_vrishchik_1797648470323.jpg';
import emblemDhanu from '../assets/images/zodiac_3d_dhanu_1797648472752.jpg';
import emblemMakar from '../assets/images/zodiac_3d_makar_1797648496846.jpg';
import emblemKumbh from '../assets/images/zodiac_3d_kumbh_1797648499319.jpg';
import emblemMeen from '../assets/images/zodiac_3d_meen_1797648498445.jpg';
import emblemPanchang from '../assets/images/zodiac_3d_panchang_1797648500423.jpg';
import emblemNumerologyRing from '../assets/images/zodiac_3d_numerology_ring_1797648499336.jpg';
import {
  buildBroadcastBackdropDecorSvg,
  buildBroadcastDeityCenterpieceSvg,
  getBroadcastStageGeometry,
  getBroadcastThreeSignSlots,
} from '../shared/broadcastReelComposer';
import {
  AnimationPresetId,
  BackdropSceneKey,
  BroadcastDeityKey,
  buildTemplateDecorSvg,
  buildTemplateFrameSvg,
  buildTemplateParticlesSvg,
  buildTemplateSlideSvg,
  isBroadcastTemplate,
  LayoutValidationReport,
  resolveAnimationPreset,
  resolveTemplateBackdropKey,
  resolveVideoTemplate,
  VideoTemplateId,
} from '../shared/videoDesignSystem';
import type { PreviewSlideSpec } from '../types/studio';
import { SvgVectorLayer } from './SvgVectorLayer';

const BROADCAST_EMBLEM_MAP: Record<string, string> = {
  mesh: emblemMesh,
  vrishabh: emblemVrishabh,
  mithun: emblemMithun,
  kark: emblemKark,
  singh: emblemSingh,
  kanya: emblemKanya,
  tula: emblemTula,
  vrishchik: emblemVrishchik,
  dhanu: emblemDhanu,
  makar: emblemMakar,
  kumbh: emblemKumbh,
  meen: emblemMeen,
  panchang: emblemPanchang,
  daily: emblemPanchang,
};

const DEITY_PORTRAIT_MAP: Partial<Record<BroadcastDeityKey, string>> = {
  ganesh: defaultGaneshPortrait,
  laxmi: laxmiPortrait,
  hanuman: hanumanPortrait,
  vishnu: vishnuPortrait,
  brahma: brahmaPortrait,
  shera_wali: sheraWaliPortrait,
};

const BACKDROP_SCENE_MAP: Record<BackdropSceneKey, string> = {
  light_temple_stage: lightTempleBackdrop,
  marble_lotus_dawn: marbleLotusDawnBackdrop,
  sandstone_mandir_arch: sandstoneMandirArchBackdrop,
  rose_palace_courtyard: rosePalaceCourtyardBackdrop,
  emerald_garden_pavilion: emeraldGardenPavilionBackdrop,
  broadcast_stage: cosmicTempleBackdrop,
  cosmic_temple: cosmicTempleLegacyBackdrop,
  celestial_backdrop: celestialBackdrop,
  crimson_velvet_sanctum: crimsonVelvetSanctumBackdrop,
  himalayan_twilight_cosmos: himalayanTwilightCosmosBackdrop,
};

function resolvePreviewEmblemSrc(emblemKey?: string): string {
  const key = (emblemKey || '').trim().toLowerCase();
  if (key.startsWith('mulank-')) return emblemNumerologyRing;
  return BROADCAST_EMBLEM_MAP[key] || emblemPanchang;
}

interface LiveVideoPreviewProps {
  templateId: VideoTemplateId;
  animationPresetId: AnimationPresetId;
  format: 'vertical' | 'landscape' | 'square';
  slides: PreviewSlideSpec[];
  layoutValidations?: LayoutValidationReport[];
  footerRight?: string;
  activeSlideIndex?: number;
  onSlideIndexChange?: (idx: number) => void;
  compact?: boolean;
  hideControls?: boolean;
  presenterEnabled?: boolean;
  presenterImageUrl?: string | null;
  enableMotion?: boolean;
  enableParticles?: boolean;
}

const STAGE_LABELS: Record<string, string> = {
  opening: 'Opening',
  main: 'Main Content',
  info: 'Info Cards',
  closing: 'Closing',
};

export const LiveVideoPreview: React.FC<LiveVideoPreviewProps> = ({
  templateId,
  animationPresetId,
  format,
  slides,
  layoutValidations,
  footerRight = 'Vedic Panchang Studio',
  activeSlideIndex,
  onSlideIndexChange,
  compact = false,
  hideControls = false,
  presenterEnabled = true,
  presenterImageUrl,
  enableMotion = false,
  enableParticles = true,
}) => {
  const [internalIndex, setInternalIndex] = useState(0);
  const [playing, setPlaying] = useState(!compact);
  const [revealKey, setRevealKey] = useState(0);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [presenterImageUrl]);

  const slideIndex = activeSlideIndex !== undefined ? activeSlideIndex : internalIndex;
  const setSlideIndex = (next: number) => {
    const safe = slides.length > 0 ? ((next % slides.length) + slides.length) % slides.length : 0;
    if (onSlideIndexChange) onSlideIndexChange(safe);
    else setInternalIndex(safe);
    setRevealKey((k) => k + 1);
  };

  const template = resolveVideoTemplate(templateId);
  const animPreset = resolveAnimationPreset(animationPresetId);
  const isBroadcast = isBroadcastTemplate(template);
  const isLightTheme = template.colors.isLightTheme;

  const dims = useMemo(() => {
    if (format === 'landscape') return { width: 1920, height: 1080 };
    if (format === 'square') return { width: 1080, height: 1080 };
    return { width: 1080, height: 1920 };
  }, [format]);

  const broadcastGeom = useMemo(() => {
    const geom = getBroadcastStageGeometry(dims.width, dims.height);
    return {
      isVertical: geom.isVertical,
      isWide: geom.isWide,
      wheelCx: geom.wheelCx,
      wheelCy: geom.wheelCy,
      spriteSize: geom.spriteSize,
      anchorBox: geom.centerpieceBox,
      diyaBox: geom.diyaBox,
      emblemBox: geom.emblemBox,
      goldFoilBox: geom.goldFoilBox,
      subscribePillBox: geom.subscribePillBox,
    };
  }, [dims]);

  const activeSlide = slides[slideIndex] || slides[0];
  const activeValidation = layoutValidations?.[slideIndex];
  const slideVariant = activeSlide?.broadcastMeta?.slideVariant || 'single';
  const isTripleHookOrClosing = slideVariant === 'hook_3rashi' || slideVariant === 'closing_3rashi';
  const threeSignSlots = useMemo(() => {
    const sv = activeSlide?.broadcastMeta?.slideVariant;
    if (sv !== 'hook_3rashi' && sv !== 'closing_3rashi') return null;
    return getBroadcastThreeSignSlots(dims.width, dims.height, sv);
  }, [dims.width, dims.height, activeSlide?.broadcastMeta?.slideVariant]);

  useEffect(() => {
    setRevealKey((k) => k + 1);
  }, [templateId, animationPresetId, slideIndex, format]);

  useEffect(() => {
    if (!playing || compact || slides.length <= 1) return;
    const ms = Math.max(2400, Math.round((activeSlide?.durationSec || 4) * 1000));
    const timer = window.setTimeout(() => {
      setSlideIndex(slideIndex + 1);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [playing, compact, slideIndex, slides.length, activeSlide?.durationSec]);

  // Layer 1: Backdrop base gradient + glow (Ken Burns target)
  const backdropSvg = useMemo(() => {
    const c = template.colors;
    if (isBroadcast) {
      return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dims.width} ${dims.height}">
          ${buildBroadcastBackdropDecorSvg(dims.width, dims.height, template)}
        </svg>
      `;
    }
    const cx1 = Math.round(dims.width * 0.84);
    const cy1 = Math.round(dims.height * 0.16);
    const cx2 = Math.round(dims.width * 0.16);
    const cy2 = Math.round(dims.height * 0.84);
    return `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dims.width} ${dims.height}">
        <defs>
          <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${c.bgPrimary}"/>
            <stop offset="52%" stop-color="${c.bgSecondary}"/>
            <stop offset="100%" stop-color="${c.bgTertiary}"/>
          </linearGradient>
          <radialGradient id="accentGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="${c.accent}" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="${c.accent}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="${dims.width}" height="${dims.height}" fill="url(#bgGrad)"/>
        <circle cx="${cx1}" cy="${cy1}" r="${Math.round(dims.width * 0.36)}" fill="url(#accentGlow)" opacity="0.24"/>
        <circle cx="${cx2}" cy="${cy2}" r="${Math.round(dims.width * 0.4)}" fill="url(#accentGlow)" opacity="0.16"/>
      </svg>
    `;
  }, [template, dims, isBroadcast]);

  // Layer 2: Rotating mandala / celestial zodiac wheel sprite
  const decorSvg = useMemo(() => {
    if (isBroadcast) {
      return buildTemplateDecorSvg(broadcastGeom.spriteSize, broadcastGeom.spriteSize, template, { isSprite: true });
    }
    return buildTemplateDecorSvg(dims.width, dims.height, template);
  }, [dims, template, isBroadcast, broadcastGeom.spriteSize]);

  // Layer 3: Ornamental border frame
  const frameSvg = useMemo(
    () => buildTemplateFrameSvg(dims.width, dims.height, template),
    [dims, template]
  );

  // Layer 4: Particle sheet (disabled by default)
  const particlesSvg = useMemo(
    () => (enableParticles && animPreset.enableParticles ? buildTemplateParticlesSvg(dims.width, dims.height, template) : ''),
    [dims, template, enableParticles, animPreset.enableParticles]
  );

  // Layer 5: Foreground slide content (fully transparent background, zero duplicate decor/frame)
  const foregroundSvg = useMemo(() => {
    if (!activeSlide) return '';
    return buildTemplateSlideSvg({
      width: dims.width,
      height: dims.height,
      template,
      slide: activeSlide,
      footerLeft: 'dashamarg.com',
      footerRight,
      slideIndex: slideIndex + 1,
      totalSlides: slides.length,
      fullyTransparent: true,
      omitDecorAndBorder: true,
      useRasterAssets: isBroadcast,
    }).svg;
  }, [dims, template, activeSlide, footerRight, slideIndex, slides.length, isBroadcast]);

  const spinDurationSec =
    animPreset.mandalaRotationDegPerSec > 0 ? Math.round(360 / animPreset.mandalaRotationDegPerSec) : 0;
  const particleDurationSec =
    animPreset.particleSpeedPxPerSec > 0
      ? Math.max(8, Math.round(dims.height / animPreset.particleSpeedPxPerSec))
      : 18;
  const kenBurnsDurSec = animPreset.id === 'dynamic' ? 7 : animPreset.id === 'minimal' ? 18 : 11;
  const sweepDurSec = animPreset.id === 'dynamic' ? 3.8 : 6.2;

  const aspectClass =
    format === 'landscape'
      ? 'aspect-video w-full'
      : format === 'square'
        ? 'aspect-square w-full max-w-[440px] mx-auto'
        : compact
          ? 'aspect-[9/16] w-full'
          : 'aspect-[9/16] w-full max-w-[330px] mx-auto';

  const stageVars = {
    '--dm-kb-dur': `${kenBurnsDurSec}s`,
    '--dm-spin-dur': `${spinDurationSec || 120}s`,
    '--dm-part-dur': `${particleDurationSec}s`,
    '--dm-sweep-dur': `${sweepDurSec}s`,
    '--dm-rev-dur': `${animPreset.revealDurationMs}ms`,
    '--dm-lift': `${animPreset.revealLiftPx}px`,
    '--dm-ease': animPreset.easingCss,
  } as React.CSSProperties;

  const mappedDeityPhoto = DEITY_PORTRAIT_MAP[template.deityKey] || null;
  const sculptedDeitySvg = useMemo(() => {
    if (!isBroadcast || mappedDeityPhoto) return '';
    return buildBroadcastDeityCenterpieceSvg(
      template.deityKey,
      broadcastGeom.anchorBox.boxW,
      broadcastGeom.anchorBox.boxH,
      template.colors
    );
  }, [isBroadcast, mappedDeityPhoto, template.deityKey, template.colors, broadcastGeom.anchorBox.boxW, broadcastGeom.anchorBox.boxH]);

  const effectivePresenterSrc = !imgError && presenterImageUrl ? presenterImageUrl : mappedDeityPhoto;
  const tc = template.colors;

  return (
    <div className="space-y-3">
      <div
        style={{
          ...stageVars,
          background: `linear-gradient(135deg, ${tc.bgPrimary} 0%, ${tc.bgSecondary} 52%, ${tc.bgTertiary} 100%)`,
        }}
        className={`relative overflow-hidden rounded-xl border border-[#C6A45B]/30 shadow-xl ${aspectClass} ${
          !playing ? 'dm-paused' : ''
        }`}
      >
        {/* 1. Backdrop (Ken Burns disabled by default) */}
        <div className={`absolute inset-0 ${enableMotion && !isBroadcast && animPreset.kenBurnsZoomMax > 1.02 ? 'dm-anim-kenburns' : ''}`}>
          {isBroadcast && (
            <>
              <img
                src={BACKDROP_SCENE_MAP[resolveTemplateBackdropKey(template)]}
                alt=""
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center"
                style={{
                  opacity: isLightTheme ? 0.78 : template.id === 'vedic_broadcast_reel' ? 1 : 0.72,
                }}
              />
              {isLightTheme && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(180deg, ${tc.bgPrimary}48 0%, ${tc.bgSecondary}28 50%, ${tc.bgTertiary}52 100%)`,
                  }}
                />
              )}
              {!isLightTheme && template.id !== 'vedic_broadcast_reel' && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(180deg, ${tc.bgPrimary}75 0%, ${tc.bgSecondary}56 50%, ${tc.bgTertiary}84 100%)`,
                  }}
                />
              )}
            </>
          )}
          <div className="absolute inset-0">
            <SvgVectorLayer svg={backdropSvg} />
          </div>
        </div>

        {/* 2. Sacred Mandala / Rotating Engraved Gold Zodiac Wheel Layer */}
        {isBroadcast ? (
          <div
            className={`absolute pointer-events-none ${spinDurationSec > 0 ? 'dm-anim-spin' : ''}`}
            style={{
              left: `${((broadcastGeom.wheelCx - broadcastGeom.spriteSize / 2) / dims.width) * 100}%`,
              top: `${((broadcastGeom.wheelCy - broadcastGeom.spriteSize / 2) / dims.height) * 100}%`,
              width: `${(broadcastGeom.spriteSize / dims.width) * 100}%`,
              height: `${(broadcastGeom.spriteSize / dims.height) * 100}%`,
              ...(isLightTheme
                ? {
                    WebkitMaskImage:
                      'radial-gradient(circle closest-side at 50% 50%, rgba(0,0,0,1) 76%, rgba(0,0,0,0) 99%)',
                    maskImage:
                      'radial-gradient(circle closest-side at 50% 50%, rgba(0,0,0,1) 76%, rgba(0,0,0,0) 99%)',
                    mixBlendMode: 'multiply' as const,
                    opacity: 0.82,
                    filter: 'invert(1) sepia(1) saturate(2.1) hue-rotate(4deg) brightness(0.92) contrast(1.18)',
                  }
                : {
                    WebkitMaskImage:
                      'radial-gradient(circle closest-side at 50% 50%, rgba(0,0,0,1) 76%, rgba(0,0,0,0) 99%)',
                    maskImage:
                      'radial-gradient(circle closest-side at 50% 50%, rgba(0,0,0,1) 76%, rgba(0,0,0,0) 99%)',
                    mixBlendMode: 'screen' as const,
                    opacity: 0.96,
                    filter: 'saturate(1.16) brightness(1.10)',
                  }),
            }}
          >
            <img
              src={rashiChakraWheelImg}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
        ) : (
          <div
            className={`absolute inset-0 flex items-center justify-center pointer-events-none ${
              spinDurationSec > 0 ? 'dm-anim-spin' : ''
            }`}
          >
            <SvgVectorLayer svg={decorSvg} />
          </div>
        )}

        {/* 2B. Divine Centerpiece Layer (Deity Cutout PNG / Sculpted 3D Vector Deity) */}
        {isBroadcast && presenterEnabled && (
          <div
            className="absolute pointer-events-none overflow-hidden"
            style={{
              left: `${(broadcastGeom.anchorBox.x / dims.width) * 100}%`,
              top: `${(broadcastGeom.anchorBox.y / dims.height) * 100}%`,
              width: `${(broadcastGeom.anchorBox.boxW / dims.width) * 100}%`,
              height: `${(broadcastGeom.anchorBox.boxH / dims.height) * 100}%`,
              ...(!imgError && presenterImageUrl
                ? {}
                : {
                    WebkitMaskImage:
                      'linear-gradient(to bottom, rgba(0,0,0,1) 92%, rgba(0,0,0,0) 100%)',
                    maskImage:
                      'linear-gradient(to bottom, rgba(0,0,0,1) 92%, rgba(0,0,0,0) 100%)',
                  }),
            }}
          >
            {effectivePresenterSrc ? (
              <img
                src={effectivePresenterSrc}
                alt={`${template.deityName} centerpiece`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-contain object-bottom"
              />
            ) : sculptedDeitySvg ? (
              <SvgVectorLayer svg={sculptedDeitySvg} className="w-full h-full block" />
            ) : null}
          </div>
        )}

        {/* 3. Ambient Floating Particles Layer */}
        {enableParticles && animPreset.enableParticles && particlesSvg && (
          <div
            className="absolute left-0 right-0 top-0 h-[200%] pointer-events-none dm-anim-particles"
            style={{ opacity: animPreset.particleOpacity }}
          >
            <SvgVectorLayer svg={particlesSvg} className="w-full h-full block" />
          </div>
        )}

        {/* 4. Golden Light Sweep Layer */}
        {animPreset.enableLightSweep && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-[#F6E299]/20 to-transparent dm-anim-sweep" />
          </div>
        )}

        {/* 5. Ornamental Border Frame */}
        <div className="absolute inset-0 pointer-events-none">
          <SvgVectorLayer svg={frameSvg} />
        </div>

        {/* 5B. Raster 24K Gold Foil Plaque & 3D Sculpted Zodiac/Surya/Mulank Emblem (sits cleanly beneath foreground SVG overlays) */}
        {isBroadcast && broadcastGeom.goldFoilBox && !isTripleHookOrClosing && (
          <div
            className="absolute pointer-events-none overflow-hidden rounded-[14px] transition-opacity duration-300"
            style={{
              left: `${((broadcastGeom.goldFoilBox.x + 2) / dims.width) * 100}%`,
              top: `${((broadcastGeom.goldFoilBox.y + 2) / dims.height) * 100}%`,
              width: `${((broadcastGeom.goldFoilBox.boxW - 4) / dims.width) * 100}%`,
              height: `${((broadcastGeom.goldFoilBox.boxH - 4) / dims.height) * 100}%`,
            }}
          >
            <img
              src={goldFoilBannerImg}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-x-[1.66] scale-y-[2.85] brightness-105 saturate-110"
            />
          </div>
        )}
        {isBroadcast && !isTripleHookOrClosing && (
          <div
            className="absolute pointer-events-none transition-opacity duration-300"
            style={{
              left: `${(broadcastGeom.emblemBox.x / dims.width) * 100}%`,
              top: `${(broadcastGeom.emblemBox.y / dims.height) * 100}%`,
              width: `${(broadcastGeom.emblemBox.boxW / dims.width) * 100}%`,
              height: `${(broadcastGeom.emblemBox.boxH / dims.height) * 100}%`,
              mixBlendMode: 'screen',
              opacity: 1,
              WebkitMaskImage:
                'radial-gradient(circle closest-side at 50% 50%, rgba(0,0,0,1) 86%, rgba(0,0,0,0) 100%)',
              maskImage:
                'radial-gradient(circle closest-side at 50% 50%, rgba(0,0,0,1) 86%, rgba(0,0,0,0) 100%)',
            }}
          >
            <img
              src={resolvePreviewEmblemSrc(activeSlide?.broadcastMeta?.emblemKey || activeSlide?.signOrNumber)}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
        )}

        {/* 6. Crisp Devanagari Typography & Cards Layer */}
        {foregroundSvg && (
          <div
            key={revealKey}
            className={`absolute inset-0 ${isBroadcast ? '' : `dm-anim-reveal ${animPreset.heroPulseIntensity > 0.35 ? 'dm-anim-pulse' : ''}`}`}
          >
            <SvgVectorLayer svg={foregroundSvg} />
          </div>
        )}

        {/* 6A. 3-Rashi Symmetrical 3D Medallions Layer (composited above ornate card fill inside bezel rings) */}
        {isBroadcast && isTripleHookOrClosing && threeSignSlots && (
          <>
            {(activeSlide?.broadcastMeta?.multiSigns || []).slice(0, 3).map((ms, mIdx) => {
              const slot = threeSignSlots.cards[mIdx];
              if (!slot) return null;
              return (
                <div
                  key={`${ms.slug}-${mIdx}`}
                  className="absolute pointer-events-none transition-opacity duration-300"
                  style={{
                    left: `${(slot.emblemBox.x / dims.width) * 100}%`,
                    top: `${(slot.emblemBox.y / dims.height) * 100}%`,
                    width: `${(slot.emblemBox.boxW / dims.width) * 100}%`,
                    height: `${(slot.emblemBox.boxH / dims.height) * 100}%`,
                    mixBlendMode: 'screen',
                    WebkitMaskImage:
                      'radial-gradient(circle closest-side at 50% 50%, rgba(0,0,0,1) 84%, rgba(0,0,0,0) 100%)',
                    maskImage:
                      'radial-gradient(circle closest-side at 50% 50%, rgba(0,0,0,1) 84%, rgba(0,0,0,0) 100%)',
                  }}
                >
                  <img
                    src={resolvePreviewEmblemSrc(ms.slug)}
                    alt={ms.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
              );
            })}
          </>
        )}

        {/* 6B. Glowing Antique Brass Diya Oil Lamp + Live Flicker Halo inside Remedy Card */}
        {isBroadcast && broadcastGeom.diyaBox && !isTripleHookOrClosing && (
          <>
            <div
              className="absolute pointer-events-none"
              style={{
                left: `${(broadcastGeom.diyaBox.x / dims.width) * 100}%`,
                top: `${(broadcastGeom.diyaBox.y / dims.height) * 100}%`,
                width: `${(broadcastGeom.diyaBox.boxW / dims.width) * 100}%`,
                height: `${(broadcastGeom.diyaBox.boxH / dims.height) * 100}%`,
                mixBlendMode: 'screen',
                WebkitMaskImage:
                  'radial-gradient(circle closest-side at 50% 50%, rgba(0,0,0,1) 80%, rgba(0,0,0,0) 100%)',
                maskImage:
                  'radial-gradient(circle closest-side at 50% 50%, rgba(0,0,0,1) 80%, rgba(0,0,0,0) 100%)',
              }}
            >
              <img
                src={glowingBrassDiyaImg}
                alt="Glowing brass diya"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div
              className="absolute pointer-events-none rounded-full dm-anim-diya-flicker"
              style={{
                left: `${((broadcastGeom.diyaBox.x + broadcastGeom.diyaBox.boxW * 0.08) / dims.width) * 100}%`,
                top: `${((broadcastGeom.diyaBox.y - broadcastGeom.diyaBox.boxH * 0.14) / dims.height) * 100}%`,
                width: `${((broadcastGeom.diyaBox.boxW * 0.84) / dims.width) * 100}%`,
                height: `${((broadcastGeom.diyaBox.boxH * 0.84) / dims.height) * 100}%`,
                background:
                  'radial-gradient(circle at 50% 50%, rgba(255,244,196,0.56) 0%, rgba(255,186,62,0.28) 38%, rgba(242,123,29,0) 72%)',
                mixBlendMode: 'screen',
              }}
            />
          </>
        )}

        {/* 6C. Live Subscribe CTA Glow Pulse */}
        {isBroadcast && activeSlide?.broadcastMeta?.showSubscribeCta !== false && (
          <div
            className="absolute pointer-events-none rounded-[18px] border-2 border-[#FFE9A3]/90 dm-anim-cta-pulse"
            style={{
              left: `${((broadcastGeom.subscribePillBox.x - 8) / dims.width) * 100}%`,
              top: `${((broadcastGeom.subscribePillBox.y - 8) / dims.height) * 100}%`,
              width: `${((broadcastGeom.subscribePillBox.w + 16) / dims.width) * 100}%`,
              height: `${((broadcastGeom.subscribePillBox.h + 16) / dims.height) * 100}%`,
              boxShadow: '0 0 18px rgba(255,94,78,0.68), inset 0 0 10px rgba(255,233,163,0.4)',
            }}
          />
        )}
      </div>

      {!hideControls && (
        <div className="space-y-2.5">
          {/* Frame Stage Switcher */}
          {slides.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 justify-center">
              {slides.map((s, idx) => {
                const sv = s.broadcastMeta?.slideVariant;
                const label =
                  sv === 'hook_3rashi'
                    ? 'Hook + 3 Signs'
                    : sv === 'rashi_spot'
                      ? s.broadcastMeta?.emblemCaption || s.signOrNumber?.toUpperCase() || `Sign ${idx}`
                      : sv === 'closing_3rashi'
                        ? 'Summary + CTA'
                        : (s.stage && STAGE_LABELS[s.stage]) || `Slide ${idx + 1}`;
                const active = idx === slideIndex;
                return (
                  <button
                    key={`${s.stage || 'slide'}-${idx}`}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setSlideIndex(idx);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors border ${
                      active
                        ? 'bg-[#C6A45B] text-[#0B1020] border-[#C6A45B]'
                        : 'bg-[#0B1020] text-[#C9BFA9] border-[#C6A45B]/20 hover:border-[#C6A45B]/45'
                    }`}
                  >
                    {idx + 1}. {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Playback + Layout Integrity Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0B1020] border border-[#C6A45B]/15 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSlideIndex(slideIndex - 1)}
                className="p-1.5 rounded bg-[#101629] hover:bg-[#182544] border border-[#C6A45B]/20 text-[#F4EBDD]"
                title="Previous frame"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#101629] hover:bg-[#182544] border border-[#C6A45B]/25 text-[#F4EBDD] font-medium whitespace-nowrap"
              >
                {playing ? <Pause className="h-3.5 w-3.5 text-[#C6A45B]" /> : <Play className="h-3.5 w-3.5 text-[#C6A45B]" />}
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSlideIndex(slideIndex + 1)}
                className="p-1.5 rounded bg-[#101629] hover:bg-[#182544] border border-[#C6A45B]/20 text-[#F4EBDD]"
                title="Next frame"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlideIndex(0);
                  setPlaying(true);
                }}
                className="p-1.5 rounded bg-[#101629] hover:bg-[#182544] border border-[#C6A45B]/20 text-[#C9BFA9]"
                title="Restart sequence"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums">
              {activeValidation ? (
                activeValidation.valid ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Layout Valid · Safe Margins OK
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-400">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {activeValidation.warnings[0] || 'Layout adjusted'}
                  </span>
                )
              ) : (
                <span className="text-[#8D877B]">
                  {template.name} · {animPreset.name}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
