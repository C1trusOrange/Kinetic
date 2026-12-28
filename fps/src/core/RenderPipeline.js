// Render passes for Game's composer. The frame target is one multisampled HDR target that is resolved once per frame:
// the world and the viewmodel are drawn into it by one pass, the bloom reads the resolved frame and keeps its result
// in its own (half resolution) target, and the output pass adds that bloom while it tone maps, so nothing is ever
// blended back into the multisampled target.
//
// Frame (Game.render): PlanarReflection (own target) -> SceneLayersPass (world, then the viewmodel in its own slice of the
//   depth range; one MSAA resolve of colour and depth) -> SceneFXPass (presets with a depth texture, PostFX.js)
//   -> KineticBloomPass (presets with bloom) -> KineticOutputPass (motion blur, occlusion, volumetric light, bloom,
//   exposure, AgX tone mapping, sRGB, colour grade) -> canvas.

import { RawShaderMaterial, GLSL3, Matrix4, Vector2, Vector3, Vector4, DataTexture, ColorManagement, SRGBTransfer, ACESFilmicToneMapping, LinearToneMapping, ReinhardToneMapping,
  CineonToneMapping, AgXToneMapping, NeutralToneMapping } from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { DEPTH_GLSL, VIEW_DEPTH } from './PostFX.js';

/**
 * Draws the world and then the viewmodel layer over it into the composer's frame target. The layers do not share depth
 * values: the viewmodel is drawn into the first VIEW_DEPTH of the depth range (so it is always in front, without clearing
 * the world's depth) and the world into the rest, which leaves one depth buffer that the screen-space effects can read.
 * three.js resolves a multisampled target at the end of every renderer.render() call, so drawing the two layers as two
 * RenderPasses copied the whole frame out of the multisampled buffer twice (and the first copy was overwritten by the
 * second). When the viewmodel layer follows, this pass leaves the world draw unresolved: the resolve blit of that one
 * render() call is skipped (three.js r169 has no switch for it, so the context's blitFramebuffer is wrapped once and
 * only drops a blit while `_holdResolve` is the renderer's current target; nothing else in a render() call blits into
 * the frame target). Measured on the Radeon 860M: -0.5..1.9 ms GPU per frame at 1932x1086 2x MSAA, -2.8..3.8 ms at
 * 2560x1440 4x MSAA.
 */
export class SceneLayersPass extends Pass {
  /**
   * @param {import('three').Scene} scene world scene
   * @param {import('three').Camera} camera world camera
   * @param {import('three').Scene} viewScene viewmodel scene (always drawn over the world)
   * @param {import('three').Camera} viewCamera viewmodel camera
   */
  constructor(scene, camera, viewScene, viewCamera) {
    super();
    this.needsSwap = false;
    this.scene = scene;
    this.camera = camera;
    this.viewScene = viewScene;
    this.viewCamera = viewCamera;
    /** Draw the viewmodel layer this frame (Game.render sets it every frame). */
    this.viewEnabled = true;
    /**
     * Resolve the multisampled frame once, after both layers (false = one resolve per layer, like two RenderPasses).
     * Off on Oculus Browser, where three.js also invalidates the multisampled colour right after each resolve.
     */
    this.singleResolve = typeof navigator === 'undefined' || !/OculusBrowser/.test(navigator.userAgent);
    /** Resolves skipped so far (tests / profiling). */
    this.skippedResolves = 0;
    this._holdResolve = null;   // render target whose resolve blit is being dropped (only during the world draw)
    this._hooked = null;        // context whose blitFramebuffer is wrapped
  }

  render(renderer, writeBuffer, readBuffer) {
    const target = this.renderToScreen ? null : readBuffer;
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    const view = this.viewEnabled;
    const gl = renderer.getContext();
    if (view && this.singleResolve && target !== null && target.samples > 0) {
      this._hookResolve(renderer);
      this._holdResolve = target;
    }
    try {
      gl.depthRange(VIEW_DEPTH, 1);
      renderer.render(this.scene, this.camera);
      this._holdResolve = null;
      if (view) {
        gl.depthRange(0, VIEW_DEPTH);
        renderer.render(this.viewScene, this.viewCamera);
      }
    } finally {
      this._holdResolve = null;
      gl.depthRange(0, 1);
    }
    renderer.autoClear = oldAutoClear;
  }

  /** Wrap the context's blitFramebuffer (once) so the world draw's MSAA resolve can be dropped. */
  _hookResolve(renderer) {
    const gl = renderer.getContext();
    if (this._hooked === gl) return;
    this._hooked = gl;
    const blit = gl.blitFramebuffer;
    const pass = this;
    gl.blitFramebuffer = function () {
      if (pass._holdResolve !== null && renderer.getRenderTarget() === pass._holdResolve) {
        pass.skippedResolves++;
        return;
      }
      blit.apply(this, arguments);
    };
  }
}

// Replaces the stock high-pass (a hard luminance step that hands the *whole* colour of every bright pixel to the
// blur, so big bright areas - a lit wall, an explosion - bloom into a screen-wide veil). This one feeds the blur only
// the energy ABOVE the threshold (soft quadratic knee, width = smoothWidth), measures brightness by the strongest
// channel as well as luminance (saturated neon has a low luminance) and caps a single pixel at 1.8 so a sun disc /
// muzzle flash / fireball (HDR 5+) cannot spray a screen-sized halo.
const HIGH_PASS_FRAG = `
  uniform sampler2D tDiffuse;
  uniform vec3 defaultColor;
  uniform float defaultOpacity;
  uniform float luminosityThreshold;
  uniform float smoothWidth;
  varying vec2 vUv;
  void main() {
    vec3 c = min( texture2D( tDiffuse, vUv ).rgb, vec3( 1.8 ) );
    float v = max( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.7 * max( c.r, max( c.g, c.b ) ) );
    float knee = max( smoothWidth, 0.001 );
    float soft = clamp( v - luminosityThreshold + knee, 0.0, 2.0 * knee );
    soft = soft * soft / ( 4.0 * knee );
    float w = max( soft, v - luminosityThreshold ) / max( v, 0.0001 );
    gl_FragColor = vec4( c * w, 1.0 );
  }`;

// Composite: the stock one adds the five blur levels with weights summing to ~3 and then multiplies the result by
// its own alpha again (so bloom energy grows with strength^2 and a uniformly bright frame is amplified several
// times over - the whiteout when an explosion lights the whole screen). Here strength is linear, the mip weights
// are normalised (strength 1 = the bloom input is added back once) and a veiling-glare limiter backs the bloom
// off when a large part of the frame is feeding it. That frame average (9 taps of the smallest blur level) is the
// same for every pixel, so the vertex shader computes it once per quad corner instead of the fragment shader per pixel.
const COMPOSITE_VERT = `
  varying vec2 vUv;
  varying float vAvg;
  uniform sampler2D blurTexture5;
  void main() {
    vUv = uv;
    vec3 v = vec3( 0.0 );
    for ( int i = 0; i < 3; i ++ ) {
      for ( int j = 0; j < 3; j ++ ) v += texture2D( blurTexture5, ( vec2( float( i ), float( j ) ) + 0.5 ) / 3.0 ).rgb;
    }
    vAvg = dot( v / 9.0, vec3( 0.2126, 0.7152, 0.0722 ) );
    gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  }`;

const COMPOSITE_FRAG = `
  varying vec2 vUv;
  varying float vAvg;
  uniform sampler2D blurTexture1;
  uniform sampler2D blurTexture2;
  uniform sampler2D blurTexture3;
  uniform sampler2D blurTexture4;
  uniform sampler2D blurTexture5;
  uniform float bloomStrength;
  uniform float bloomRadius;
  uniform float bloomFactors[NUM_MIPS];
  uniform vec3 bloomTintColors[NUM_MIPS];
  float lerpBloomFactor( const in float factor ) {
    return mix( factor, 1.2 - factor, bloomRadius );
  }
  void main() {
    float w0 = lerpBloomFactor( bloomFactors[0] );
    float w1 = lerpBloomFactor( bloomFactors[1] );
    float w2 = lerpBloomFactor( bloomFactors[2] );
    float w3 = lerpBloomFactor( bloomFactors[3] );
    float w4 = lerpBloomFactor( bloomFactors[4] );
    vec3 b = w0 * texture2D( blurTexture1, vUv ).rgb + w1 * texture2D( blurTexture2, vUv ).rgb
           + w2 * texture2D( blurTexture3, vUv ).rgb + w3 * texture2D( blurTexture4, vUv ).rgb
           + w4 * texture2D( blurTexture5, vUv ).rgb;
    b *= bloomStrength / ( w0 + w1 + w2 + w3 + w4 );
    gl_FragColor = vec4( b / ( 1.0 + 3.0 * vAvg ), 1.0 );
  }`;

/**
 * UnrealBloomPass with the soft-knee high pass and normalised composite above. It does not blend its result back
 * into the frame: the composite stays in `outputTexture` (half resolution) and KineticOutputPass adds it while tone
 * mapping (same sum, but no full-resolution additive pass into the multisampled target and no extra MSAA resolve).
 * Its blur targets have no depth buffers (fullscreen passes never depth test).
 */
export class KineticBloomPass extends UnrealBloomPass {
  /**
   * @param {number} width  drawing-buffer width in pixels
   * @param {number} height drawing-buffer height in pixels
   */
  constructor(width, height) {
    super({ x: width, y: height }, 0.45, 0.85, 0.7);
    for (const rt of [this.renderTargetBright, ...this.renderTargetsHorizontal, ...this.renderTargetsVertical]) rt.depthBuffer = false;
    const hp = this.materialHighPassFilter;
    hp.fragmentShader = HIGH_PASS_FRAG;
    hp.needsUpdate = true;
    this.compositeMaterial.vertexShader = COMPOSITE_VERT;
    this.compositeMaterial.fragmentShader = COMPOSITE_FRAG;
    this.compositeMaterial.needsUpdate = true;
    /** true: leave the composite in outputTexture for the output pass; false: stock additive blend into the frame. */
    this.fold = true;
  }

  /** The bloom composite of the last render (half resolution, linear HDR); add it to the frame before tone mapping. */
  get outputTexture() {
    return this.renderTargetsHorizontal[0].texture;
  }

  /** Free every GPU resource (three's UnrealBloomPass.dispose leaves the high-pass material's program alive). */
  dispose() {
    super.dispose();
    this.materialHighPassFilter.dispose();
  }

  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    if (!this.fold) {
      super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
      return;
    }
    renderer.getClearColor(this._oldClearColor);
    this.oldClearAlpha = renderer.getClearAlpha();
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setClearColor(this.clearColor, 0);
    const quad = this.fsQuad;

    // 1. extract the energy above the threshold (half resolution)
    this.highPassUniforms.tDiffuse.value = readBuffer.texture;
    this.highPassUniforms.luminosityThreshold.value = this.threshold;
    quad.material = this.materialHighPassFilter;
    renderer.setRenderTarget(this.renderTargetBright);
    renderer.clear();
    quad.render(renderer);

    // 2. separable blur down the mip chain
    let input = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i];
      quad.material = m;
      m.uniforms.colorTexture.value = input.texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
      renderer.setRenderTarget(this.renderTargetsHorizontal[i]);
      renderer.clear();
      quad.render(renderer);
      m.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
      renderer.setRenderTarget(this.renderTargetsVertical[i]);
      renderer.clear();
      quad.render(renderer);
      input = this.renderTargetsVertical[i];
    }

    // 3. composite the mips into renderTargetsHorizontal[0] (= outputTexture; its blur content is no longer needed)
    const cu = this.compositeMaterial.uniforms;
    quad.material = this.compositeMaterial;
    cu.bloomStrength.value = this.strength;
    cu.bloomRadius.value = this.radius;
    cu.bloomTintColors.value = this.bloomTintColors;
    renderer.setRenderTarget(this.renderTargetsHorizontal[0]);
    renderer.clear();
    quad.render(renderer);

    renderer.setClearColor(this._oldClearColor, this.oldClearAlpha);
    renderer.autoClear = oldAutoClear;
  }
}

const OUTPUT_VERT = `
  precision highp float;
  in vec3 position;
  in vec2 uv;
  out vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }`;

const OUTPUT_FRAG = `
  precision highp float;
  precision highp sampler2D;
  uniform sampler2D tDiffuse, tBloom;
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>
  uniform float saturation;
  uniform vec4 uGrade;                    // strength, contrast, vignette, saturation
  uniform vec3 uLift, uGamma, uGain;
  uniform vec4 uShadowTint, uLightTint;   // display colour - 0.5, strength
  uniform float uAspect, uSteps;           // width / height; brightness steps per channel (0 = all)
  in vec2 vUv;
  out vec4 outColor;
  #ifdef USE_FX
  uniform sampler2D tFx, tDepth;
  uniform vec2 uNearFar;
  uniform mat4 uReproject;
  uniform vec2 uBlur;                     // strength, longest streak (screen heights)
  ${DEPTH_GLSL}
  #endif
  float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
  void main() {
    vec3 col = texture( tDiffuse, vUv ).rgb;
    #ifdef USE_FX
    ivec2 full = textureSize( tDepth, 0 );
    float d = texelFetch( tDepth, min( ivec2( vUv * vec2( full ) ), full - 1 ), 0 ).r;
    if ( d >= VIEW_DEPTH ) {
      // motion blur: where was this point of the world on the last frame?
      if ( uBlur.x > 0.0 ) {
        vec4 was = uReproject * vec4( vUv * 2.0 - 1.0, ( d - VIEW_DEPTH ) / ( 1.0 - VIEW_DEPTH ) * 2.0 - 1.0, 1.0 );
        vec2 v = ( vUv - ( was.xy / was.w * 0.5 + 0.5 ) ) * uBlur.x;
        vec2 c = ( vUv - 0.5 ) * vec2( uAspect, 1.0 );
        v *= smoothstep( 0.02, 0.3, length( c ) );        // the aim point stays sharp
        float len = length( v * vec2( uAspect, 1.0 ) );
        if ( len * float( full.y ) > 1.0 ) {
          v *= min( 1.0, uBlur.y / len );
          float j = ign( gl_FragCoord.xy ) - 0.5, w = 1.0;
          for ( int i = 0; i < 8; i ++ ) {
            vec2 p = vUv + v * ( ( float( i ) + 0.5 + j ) / 8.0 - 0.5 );
            float k = step( VIEW_DEPTH, textureLod( tDepth, p, 0.0 ).r );   // the weapon does not smear into the world
            col += min( textureLod( tDiffuse, p, 0.0 ).rgb, vec3( 12.0 ) ) * k;
            w += k;
          }
          col /= w;
        }
      }
      // half-resolution effects: bilinear, but only from texels at this pixel's depth
      float z = viewDist( d, uNearFar );
      ivec2 hm = textureSize( tFx, 0 ) - 1;
      vec2 hp = vUv * vec2( full ) * 0.5 - 0.25, f = fract( hp );
      ivec2 b = ivec2( floor( hp ) );
      vec4 fx = vec4( 0.0 );
      float wSum = 0.0;
      for ( int i = 0; i < 4; i ++ ) {
        ivec2 o = ivec2( i & 1, i >> 1 ), q = clamp( b + o, ivec2( 0 ), hm );
        float dq = texelFetch( tDepth, min( q * 2, full - 1 ), 0 ).r;
        float w = mix( 1.0 - f.x, f.x, float( o.x ) ) * mix( 1.0 - f.y, f.y, float( o.y ) ) + 0.01;
        w *= dq < VIEW_DEPTH ? 0.0001 : 1.0 / ( 0.02 + abs( viewDist( dq, uNearFar ) - z ) / z );
        fx += texelFetch( tFx, q, 0 ) * w;
        wSum += w;
      }
      fx /= wSum;
      // light sources are not darkened by what is next to them
      col *= mix( fx.a, 1.0, smoothstep( 0.7, 1.8, max( col.r, max( col.g, col.b ) ) ) );
      col += fx.rgb;
    }
    #endif
    col += texture( tBloom, vUv ).rgb;
    #ifdef LINEAR_TONE_MAPPING
    col = LinearToneMapping( col );
    #elif defined( REINHARD_TONE_MAPPING )
    col = ReinhardToneMapping( col );
    #elif defined( CINEON_TONE_MAPPING )
    col = CineonToneMapping( col );
    #elif defined( ACES_FILMIC_TONE_MAPPING )
    col = ACESFilmicToneMapping( col );
    #elif defined( AGX_TONE_MAPPING )
    col = AgXToneMapping( col );
    #elif defined( NEUTRAL_TONE_MAPPING )
    col = NeutralToneMapping( col );
    #endif
    // saturation around the luminance (AgX's highlight desaturation is smooth but a little grey on its own)
    float luma = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
    col = max( vec3( luma ) + ( col - vec3( luma ) ) * saturation * mix( 1.0, uGrade.w, uGrade.x ), vec3( 0.0 ) );
    #ifdef SRGB_TRANSFER
    col = sRGBTransferOETF( vec4( col, 1.0 ) ).rgb;
    #endif
    // colour grade, in display space: lift / gamma / gain, contrast around middle grey, split toning, vignette
    if ( uGrade.x > 0.0 ) {
      vec3 g = clamp( col * uGain + uLift * ( 1.0 - col ), 0.0, 1.0 );
      g = pow( g, uGamma );
      vec3 s = g * g * ( 3.0 - 2.0 * g );
      g = mix( g, s, uGrade.y );
      float l = dot( g, vec3( 0.299, 0.587, 0.114 ) );
      g += uShadowTint.rgb * uShadowTint.w * ( 1.0 - l ) * ( 1.0 - l ) * smoothstep( 0.0, 0.12, l ) + uLightTint.rgb * uLightTint.w * l * l;
      vec2 c = ( vUv - 0.5 ) * vec2( mix( 1.0, uAspect, 0.5 ), 1.0 );
      g *= 1.0 - uGrade.z * smoothstep( 0.35, 1.05, length( c ) * 1.25 );
      col = mix( col, clamp( g, 0.0, 1.0 ), uGrade.x );
    }
    // retro look: few brightness steps, mixed by a 4x4 ordered dither
    if ( uSteps > 0.0 ) {
      ivec2 q = ivec2( gl_FragCoord.xy ) & 3;
      int a = q.x ^ q.y;
      float t = ( float( ( ( a & 1 ) << 3 ) | ( ( q.y & 1 ) << 2 ) | ( a & 2 ) | ( q.y >> 1 ) ) + 0.5 ) / 16.0;
      outColor = vec4( floor( clamp( col, 0.0, 1.0 ) * uSteps + t ) / uSteps, 1.0 );
      return;
    }
    // half a display step of noise hides the banding of dark gradients
    outColor = vec4( col + ( ign( gl_FragCoord.xy + 17.0 ) - 0.5 ) / 255.0, 1.0 );
  }`;

const TONE_DEFINES = new Map([
  [LinearToneMapping, 'LINEAR_TONE_MAPPING'], [ReinhardToneMapping, 'REINHARD_TONE_MAPPING'],
  [CineonToneMapping, 'CINEON_TONE_MAPPING'], [ACESFilmicToneMapping, 'ACES_FILMIC_TONE_MAPPING'],
  [AgXToneMapping, 'AGX_TONE_MAPPING'], [NeutralToneMapping, 'NEUTRAL_TONE_MAPPING'],
]);

/** Neutral grade: what a map without theme.grade gets. */
const GRADE_DEFAULT = { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], contrast: 0.12, saturation: 1, vignette: 0.22,
  shadows: null, highlights: null, split: 0.12 };

/**
 * Final pass: screen-space effects (motion blur, occlusion, volumetric light) and bloom on the linear frame, then
 * exposure, the renderer's tone mapping, `uniforms.saturation`, the output colour space and the map's colour grade.
 * Set `bloomTexture` and `fx` every frame (null = off). With and without the screen-space effects are two materials
 * (two programs that both stay compiled); everything else is switched by uniforms.
 * It never swaps the composer's buffers (it is always the last pass and writes to the canvas), so the frame stays in
 * the composer's readBuffer and the composer's second HDR target is never allocated.
 */
export class KineticOutputPass extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this._black = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    this._black.needsUpdate = true;
    this.uniforms = {
      tDiffuse: { value: null }, tBloom: { value: this._black }, toneMappingExposure: { value: 1 }, saturation: { value: 1 },
      uGrade: { value: new Vector4(0, 0, 0, 1) }, uLift: { value: new Vector3() }, uGamma: { value: new Vector3(1, 1, 1) }, uGain: { value: new Vector3(1, 1, 1) },
      uShadowTint: { value: new Vector4() }, uLightTint: { value: new Vector4() }, uAspect: { value: 1 }, uSteps: { value: 0 },
      tFx: { value: null }, tDepth: { value: null }, uNearFar: { value: new Vector2() }, uReproject: { value: new Matrix4() }, uBlur: { value: new Vector2() },
    };
    const make = name => new RawShaderMaterial({
      name, glslVersion: GLSL3, uniforms: this.uniforms, vertexShader: OUTPUT_VERT, fragmentShader: OUTPUT_FRAG,
    });
    this.material = make('KineticOutput');
    this.fxMaterial = make('KineticOutputFX');
    this.fsQuad = new FullScreenQuad(this.material);
    /** @type {import('three').Texture|null} bloom to add this frame */
    this.bloomTexture = null;
    /** @type {import('./PostFX.js').SceneFXPass|null} screen-space effects of this frame */
    this.fx = null;
    this._colorSpace = null;
    this._toneMapping = null;
  }

  /**
   * Set the colour grade.
   * @param {object|null} grade theme.grade: lift / gamma / gain [r,g,b], contrast, saturation, vignette, shadows / highlights
   *   (split-toning colours, '#rrggbb'), split (their strength); missing fields use GRADE_DEFAULT
   * @param {number} strength 0 = off .. 1 (the 'Colour grading' setting)
   */
  setGrade(grade, strength) {
    const g = { ...GRADE_DEFAULT, ...grade }, u = this.uniforms;
    u.uGrade.value.set(strength, g.contrast, g.vignette, g.saturation);
    u.uLift.value.set(...g.lift);
    u.uGamma.value.set(1 / g.gamma[0], 1 / g.gamma[1], 1 / g.gamma[2]);
    u.uGain.value.set(...g.gain);
    const tint = (v, hex) => {
      const n = hex ? parseInt(hex.slice(1), 16) : 0x808080;
      v.set(((n >> 16) & 255) / 255 - 0.5, ((n >> 8) & 255) / 255 - 0.5, (n & 255) / 255 - 0.5, hex ? g.split : 0);
    };
    tint(u.uShadowTint.value, g.shadows);
    tint(u.uLightTint.value, g.highlights);
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.uniforms, fx = this.fx;
    u.tDiffuse.value = readBuffer.texture;
    u.tBloom.value = this.bloomTexture || this._black;
    u.toneMappingExposure.value = renderer.toneMappingExposure;
    u.uAspect.value = readBuffer.width / Math.max(1, readBuffer.height);
    if (fx) {
      u.tFx.value = fx.target.texture;
      u.tDepth.value = readBuffer.depthTexture;
      u.uNearFar.value.copy(fx.nearFar.value);
      u.uReproject.value.copy(fx.motion.reproject);
      u.uBlur.value.set(fx.motion.strength, fx.motion.maxStreak);
    }
    if (this._colorSpace !== renderer.outputColorSpace || this._toneMapping !== renderer.toneMapping) {
      this._colorSpace = renderer.outputColorSpace;
      this._toneMapping = renderer.toneMapping;
      const d = {};
      if (ColorManagement.getTransfer(this._colorSpace) === SRGBTransfer) d.SRGB_TRANSFER = '';
      const tm = TONE_DEFINES.get(this._toneMapping);
      if (tm) d[tm] = '';
      this.material.defines = d;
      this.fxMaterial.defines = { ...d, USE_FX: '' };
      this.material.needsUpdate = true;
      this.fxMaterial.needsUpdate = true;
    }
    this.fsQuad.material = fx ? this.fxMaterial : this.material;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear(renderer.autoClearColor, renderer.autoClearDepth, renderer.autoClearStencil);
    }
    this.fsQuad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.fxMaterial.dispose();
    this.fsQuad.dispose();
    this._black.dispose();
  }
}
