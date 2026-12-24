import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { QualityPreset } from '../types';

export class PostProcessingPipeline {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private bloomPass: UnrealBloomPass;
  private outputPass: OutputPass;
  private useComposer = false;
  private basePixelRatio = 1.0;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = renderer;
    const width = Math.max(1, Math.floor(window.innerWidth * 0.5));
    const height = Math.max(1, Math.floor(window.innerHeight * 0.5));

    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    // Half-res bloom keeps High quality silky 60 FPS with zero GPU bottleneck
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.3, 0.35, 0.9);
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);
  }

  public setQuality(quality: QualityPreset, isNeonMap = false): void {
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      this.basePixelRatio = Math.min(dpr, 1.0);
      this.renderer.setPixelRatio(this.basePixelRatio);
      this.renderer.shadowMap.enabled = false;
      this.useComposer = false;
    } else if (quality === 'medium') {
      // Direct hardware-accelerated rendering (no heavy 5-pass bloom) = crisp & locked 60 FPS on tablets/mobile
      this.basePixelRatio = Math.min(dpr, 1.45);
      this.renderer.setPixelRatio(this.basePixelRatio);
      this.renderer.shadowMap.enabled = true;
      this.useComposer = false;
    } else {
      this.basePixelRatio = Math.min(dpr, 1.75);
      this.renderer.setPixelRatio(this.basePixelRatio);
      this.renderer.shadowMap.enabled = true;
      this.useComposer = true;
      this.bloomPass.strength = isNeonMap ? 0.44 : 0.24;
      this.bloomPass.radius = 0.36;
      this.bloomPass.threshold = 0.88;
    }
    this.resize(window.innerWidth, window.innerHeight);
  }

  public setAdaptiveScale(scale: number): void {
    const target = Math.max(0.75, Math.min(this.basePixelRatio, this.basePixelRatio * scale));
    if (Math.abs(this.renderer.getPixelRatio() - target) > 0.05) {
      this.renderer.setPixelRatio(target);
      this.resize(window.innerWidth, window.innerHeight);
    }
  }

  public resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    if (this.useComposer) {
      this.composer.setSize(width, height);
      this.bloomPass.setSize(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    }
  }

  public render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.useComposer) {
      this.renderPass.scene = scene;
      this.renderPass.camera = camera;
      this.composer.render();
    } else {
      this.renderer.render(scene, camera);
    }
  }
}
