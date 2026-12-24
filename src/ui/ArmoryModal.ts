import * as THREE from 'three';
import { CamoId, Loadout, WeaponId } from '../types';
import { CAMOS, PRIMARY_WEAPONS, SECONDARY_WEAPONS, WEAPONS } from '../weapons/WeaponRegistry';
import { buildWeaponModel } from '../graphics/WeaponModels';

export class ArmoryModal {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private previewGroup = new THREE.Group();
  private rafId = 0;
  private dragRotY = 0.65;
  private dragRotX = 0.12;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private boundPointerUp = () => {
    this.dragging = false;
  };

  public open(
    container: HTMLElement,
    currentLoadout: Loadout,
    onSave: (next: Loadout) => void,
    onClose: () => void
  ): void {
    const draft: Loadout = { ...currentLoadout };
    let selectedWeapon: WeaponId = draft.primary;
    let activeTab: 'primary' | 'secondary' = 'primary';

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    container.appendChild(backdrop);

    const renderModal = () => {
      const list = activeTab === 'primary' ? PRIMARY_WEAPONS : SECONDARY_WEAPONS;
      const wDef = WEAPONS[selectedWeapon];

      backdrop.innerHTML = `
        <div class="modal-card">
          <div class="modal-header">
            <div class="modal-title">ARMORY & LOADOUT</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn ${activeTab === 'primary' ? 'primary' : ''}" id="tab-primary">PRIMARY</button>
              <button class="btn ${activeTab === 'secondary' ? 'primary' : ''}" id="tab-secondary">SECONDARY</button>
              <button class="btn" id="armory-close">CLOSE</button>
            </div>
          </div>

          <div class="armory-layout">
            <div class="armory-list">
              ${list
                .map((id) => {
                  const w = WEAPONS[id];
                  const isEquipped = draft.primary === id || draft.secondary === id;
                  return `<div class="weapon-item ${selectedWeapon === id ? 'active' : ''}" data-wid="${id}">
                    <div>
                      <div style="font-weight:800;font-size:13px;">${w.name}</div>
                      <div style="font-size:11px;color:var(--text-dim);">${w.category}</div>
                    </div>
                    ${isEquipped ? '<span style="font-size:10px;font-family:var(--font-mono);color:var(--cyan);">EQUIPPED</span>' : ''}
                  </div>`;
                })
                .join('')}
            </div>

            <div>
              <div class="armory-preview-box" id="armory-3d-host">
                <div class="preview-hint">DRAG TO ROTATE 3D</div>
              </div>

              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;">
                <div>
                  <div style="font-size:18px;font-weight:900;letter-spacing:0.06em;">${wDef.name}</div>
                  <div style="font-size:12px;color:var(--text-dim);font-family:var(--font-mono);">${wDef.category} · MAG ${wDef.magSize} · ${wDef.rpm} RPM</div>
                </div>
                <button class="btn primary" id="armory-equip">EQUIP & SAVE</button>
              </div>

              <div class="stat-bars">
                ${this.renderStat('DAMAGE', wDef.stats.damage)}
                ${this.renderStat('FIRE RATE', wDef.stats.fireRate)}
                ${this.renderStat('ACCURACY', wDef.stats.accuracy)}
                ${this.renderStat('RANGE', wDef.stats.range)}
                ${this.renderStat('MOBILITY', wDef.stats.mobility)}
              </div>

              <div style="margin-top:14px;font-size:11px;font-family:var(--font-mono);color:var(--text-dim);letter-spacing:0.1em;">WEAPON CAMO / FINISH</div>
              <div class="camo-row">
                ${(Object.keys(CAMOS) as CamoId[])
                  .map((cid) => {
                    const c = CAMOS[cid];
                    return `<div class="camo-swatch ${draft.camo === cid ? 'active' : ''}" data-cid="${cid}">
                      <span class="camo-dot" style="background:${c.swatchHex};border-color:${c.accentHex};"></span>
                      <span>${c.name}</span>
                    </div>`;
                  })
                  .join('')}
              </div>
            </div>
          </div>
        </div>
      `;

      const host = backdrop.querySelector('#armory-3d-host') as HTMLElement;
      this.mountPreview(host, selectedWeapon, draft.camo);

      backdrop.querySelector('#tab-primary')!.addEventListener('click', () => {
        activeTab = 'primary';
        selectedWeapon = draft.primary;
        this.disposePreview();
        renderModal();
      });
      backdrop.querySelector('#tab-secondary')!.addEventListener('click', () => {
        activeTab = 'secondary';
        selectedWeapon = draft.secondary;
        this.disposePreview();
        renderModal();
      });
      backdrop.querySelector('#armory-close')!.addEventListener('click', () => {
        this.disposePreview();
        backdrop.remove();
        onClose();
      });

      backdrop.querySelectorAll('.weapon-item').forEach((el) => {
        el.addEventListener('click', () => {
          selectedWeapon = (el as HTMLElement).dataset.wid as WeaponId;
          if (activeTab === 'primary') draft.primary = selectedWeapon;
          else draft.secondary = selectedWeapon;
          this.disposePreview();
          renderModal();
        });
      });

      backdrop.querySelectorAll('.camo-swatch').forEach((el) => {
        el.addEventListener('click', () => {
          draft.camo = (el as HTMLElement).dataset.cid as CamoId;
          this.disposePreview();
          renderModal();
        });
      });

      backdrop.querySelector('#armory-equip')!.addEventListener('click', () => {
        onSave(draft);
        this.disposePreview();
        backdrop.remove();
        onClose();
      });
    };

    renderModal();
  }

  private renderStat(label: string, val: number): string {
    return `<div>
      <div class="stat-row-top"><span>${label}</span><span>${val}</span></div>
      <div class="stat-track"><div class="stat-fill" style="width:${val}%"></div></div>
    </div>`;
  }

  private mountPreview(host: HTMLElement, weaponId: WeaponId, camoId: CamoId): void {
    const w = host.clientWidth || 520;
    const h = host.clientHeight || 240;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.05, 30);
    this.camera.position.set(0, 0.08, 1.05);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(2, 3, 3);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x00e5ff, 1.4);
    rim.position.set(-2.5, 1, -2);
    this.scene.add(rim);

    this.previewGroup = new THREE.Group();
    const model = buildWeaponModel(weaponId, camoId);
    model.root.scale.setScalar(1.45);
    this.previewGroup.add(model.root);
    this.scene.add(this.previewGroup);

    host.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('pointercancel', this.boundPointerUp);
    host.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.dragRotY += (e.clientX - this.lastX) * 0.012;
      this.dragRotX = Math.max(-0.5, Math.min(0.5, this.dragRotX + (e.clientY - this.lastY) * 0.008));
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });

    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      if (!this.dragging) this.dragRotY += 0.008;
      this.previewGroup.rotation.set(this.dragRotX, this.dragRotY, 0);
      this.renderer?.render(this.scene!, this.camera!);
    };
    tick();
  }

  private disposePreview(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('pointercancel', this.boundPointerUp);
    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
  }
}
