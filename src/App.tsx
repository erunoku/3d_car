import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

interface CarColor {
  name: string;
  hex: string;
  value: number;
}

const CAR_COLORS: CarColor[] = [
  { name: 'Красный', hex: '#c8102e', value: 0xc8102e },
  { name: 'Синий', hex: '#1d4ed8', value: 0x1d4ed8 },
  { name: 'Серебристый', hex: '#b8c0cc', value: 0xb8c0cc },
  { name: 'Чёрный', hex: '#18181b', value: 0x18181b },
  { name: 'Белый', hex: '#f4f4f5', value: 0xf4f4f5 },
  { name: 'Зелёный', hex: '#166534', value: 0x166534 },
];

const CAMERA_VIEWS = [
  { id: '3/4', label: '3/4', pos: [4, 2.0, 5.2] as const },
  { id: 'front', label: 'Спереди', pos: [0, 1.4, 6.2] as const },
  { id: 'side', label: 'Сбоку', pos: [6.2, 1.5, 0] as const },
  { id: 'back', label: 'Сзади', pos: [0, 1.8, -6.2] as const },
];

const CAR_SPECS = [
  { key: 'Двигатель', value: '5.7 л, V10' },
  { key: 'Мощность', value: '612 л.с.' },
  { key: 'Разгон 0–100 км/ч', value: '3.9 с' },
  { key: 'Привод', value: 'Задний' },
  { key: 'Коробка', value: 'Механика, 6 ступеней' },
  { key: 'Цена', value: 'по запросу' },
];

function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const bodyMaterialsRef = useRef<THREE.MeshPhongMaterial[]>([]);
  const autoRotateRef = useRef(false);

  const [isLoading, setIsLoading] = useState(true);
  const [loadInfo, setLoadInfo] = useState('');
  const [selectedColor, setSelectedColor] = useState<CarColor>(CAR_COLORS[0]);
  const [activeView, setActiveView] = useState('3/4');
  const [autoRotate, setAutoRotate] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
      controlsRef.current.autoRotateSpeed = 1.8;
    }
  }, [autoRotate]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      60,
      container.clientWidth / container.clientHeight,
      0.1,
      1000
    );
    camera.position.set(4, 2.0, 5.2);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x2a2a35, 0.9);
    hemiLight.position.set(0, 20, 0);

    const keyLight = new THREE.DirectionalLight(0xfff8f0, 1.8);
    keyLight.position.set(6, 10, 8);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 1.0);
    fillLight.position.set(-7, 5, 5);

    const rimLight = new THREE.DirectionalLight(0xffffff, 1.4);
    rimLight.position.set(0, 7, -9);

    scene.add(ambientLight, hemiLight, keyLight, fillLight, rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 1.8;
    controls.target.set(0, 0, 0);
    controls.update();
    controlsRef.current = controls;

    let isCancelled = false;
    let loadedObject: THREE.Group | null = null;
    bodyMaterialsRef.current = [];

    const loadModel = async () => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}cartrera_mii.obj.gz`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const total = Number(res.headers.get('content-length') || 0);
        let loaded = 0;
        let gzBuffer: Uint8Array;

        const reader = res.body?.getReader();
        if (reader) {
          const chunks: Uint8Array[] = [];
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (isCancelled) return;
            chunks.push(value);
            loaded += value.length;
            if (total > 0) {
              setLoadInfo(`${Math.round((loaded / total) * 100)}%`);
            } else {
              setLoadInfo(`${(loaded / (1024 * 1024)).toFixed(1)} MB`);
            }
          }
          gzBuffer = new Uint8Array(loaded);
          let offset = 0;
          for (const chunk of chunks) {
            gzBuffer.set(chunk, offset);
            offset += chunk.length;
          }
        } else {
          gzBuffer = new Uint8Array(await res.arrayBuffer());
        }

        if (isCancelled) return;
        setLoadInfo('Распаковка...');

        const decompressedStream = new Blob([gzBuffer as BlobPart])
          .stream()
          .pipeThrough(new DecompressionStream('gzip'));
        const objText = await new Response(decompressedStream).text();

        if (isCancelled) return;
        const obj = new OBJLoader().parse(objText);

        // Удаляем служебные виджеты рига
        const rigWidgets: THREE.Object3D[] = [];
        obj.traverse((child) => {
          if (child.name.startsWith('WGT-CarRig')) {
            rigWidgets.push(child);
          }
        });
        rigWidgets.forEach((w) => w.parent?.remove(w));

        const materialColors: Record<
          string,
          { color: number; specular?: number; shininess?: number; opacity?: number }
        > = {
          Body: { color: CAR_COLORS[0].value, specular: 0xffffff, shininess: 90 },
          Wing: { color: 0x1a1c20, specular: 0x555555, shininess: 60 },
          Carbon2: { color: 0x1f2228, specular: 0x444444, shininess: 50 },
          Details: { color: 0x1a1c20, specular: 0x555555, shininess: 50 },
          Material: { color: 0x22252b, specular: 0x444444, shininess: 40 },
          'Material.001': { color: 0x2a2e36, specular: 0x555555, shininess: 50 },
          Glass: { color: 0x111827, specular: 0xffffff, shininess: 120, opacity: 0.45 },
          Light_glass: { color: 0xe5e7eb, specular: 0xffffff, shininess: 120, opacity: 0.55 },
          Caliper: { color: 0xf59e0b, specular: 0xffffff, shininess: 70 },
          Roter: { color: 0x88929b, specular: 0xffffff, shininess: 100 },
          Wheel_red: { color: 0x262930, specular: 0x777777, shininess: 60 },
          Wheel_Blue: { color: 0x262930, specular: 0x777777, shininess: 60 },
          interior: { color: 0x202228, specular: 0x222222, shininess: 20 },
          RecaroSpeed: { color: 0x262930, specular: 0x222222, shininess: 20 },
          'RecaroSpeed.001': { color: 0x262930, specular: 0x222222, shininess: 20 },
          color2: { color: 0x2b2f38, specular: 0x444444, shininess: 40 },
        };

        obj.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((mat) => {
            if (!(mat instanceof THREE.MeshPhongMaterial)) return;
            const cfg = materialColors[mat.name] ?? {
              color: 0x333740,
              specular: 0x444444,
              shininess: 50,
            };
            mat.color.setHex(cfg.color);
            mat.specular.setHex(cfg.specular ?? 0x555555);
            mat.shininess = cfg.shininess ?? 60;
            if (cfg.opacity !== undefined) {
              mat.transparent = true;
              mat.opacity = cfg.opacity;
            }
            if (mat.name === 'Body') {
              bodyMaterialsRef.current.push(mat);
            }
            mat.needsUpdate = true;
          });
        });

        // Автомасштаб и центрирование модели
        const box = new THREE.Box3().setFromObject(obj);
        const maxDim = Math.max(...box.getSize(new THREE.Vector3()).toArray());
        if (maxDim > 0) obj.scale.setScalar(5 / maxDim);

        obj.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(obj);
        const center = scaledBox.getCenter(new THREE.Vector3());
        obj.position.sub(center);

        loadedObject = obj;
        scene.add(obj);
        setIsLoading(false);
      } catch (err) {
        console.error('Ошибка загрузки модели:', err);
        if (!isCancelled) {
          setLoadInfo('Ошибка загрузки');
        }
      }
    };

    loadModel();

    const updateSize = () => {
      if (!container.clientWidth || !container.clientHeight) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };

    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      isCancelled = true;
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      if (loadedObject) scene.remove(loadedObject);
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleColorSelect = (color: CarColor) => {
    setSelectedColor(color);
    bodyMaterialsRef.current.forEach((mat) => {
      mat.color.setHex(color.value);
      mat.needsUpdate = true;
    });
  };

  const handleViewSelect = (viewId: string) => {
    const view = CAMERA_VIEWS.find((v) => v.id === viewId);
    if (!view || !cameraRef.current || !controlsRef.current) return;
    setActiveView(viewId);
    cameraRef.current.position.set(view.pos[0], view.pos[1], view.pos[2]);
    controlsRef.current.target.set(0, 0, 0);
    controlsRef.current.update();
  };

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="navbar-brand">
          <span className="navbar-dot" />
          <span>AUTO SHOWROOM 3D</span>
        </div>

        <div className="navbar-actions">
          <button
            type="button"
            className={`nav-btn ${autoRotate ? 'active' : ''}`}
            onClick={() => setAutoRotate((prev) => !prev)}
          >
            {autoRotate ? 'Стоп вращение' : 'Автовращение'}
          </button>
          <button
            type="button"
            className="nav-btn"
            onClick={() => handleViewSelect('3/4')}
          >
            Сброс камеры
          </button>
          <button
            type="button"
            className="nav-btn"
            onClick={() => setSidebarOpen((prev) => !prev)}
          >
            {sidebarOpen ? 'Скрыть панель' : 'Показать панель'}
          </button>
        </div>
      </header>

      <div className="workspace">
        <main className="stage">
          <div ref={containerRef} className="stage-canvas" />
          <div className="stage-hint">
            Вращайте машину мышью, колесо — приближение
          </div>
          {isLoading && (
            <div className="stage-loader" style={{ flexDirection: 'column', gap: '10px' }}>
              <div className="loader" />
              {loadInfo && (
                <div style={{ color: '#9ca3af', fontSize: '13px' }}>{loadInfo}</div>
              )}
            </div>
          )}
        </main>

        {sidebarOpen && (
          <aside className="sidebar">
            <div className="view-tabs">
              {CAMERA_VIEWS.map((view) => (
                <button
                  key={view.id}
                  type="button"
                  className={`view-tab ${activeView === view.id ? 'active' : ''}`}
                  onClick={() => handleViewSelect(view.id)}
                >
                  {view.label}
                </button>
              ))}
            </div>

            <div className="car-brand">Porsche</div>
            <h1 className="car-title">Carrera GT</h1>
            <p className="car-desc">
              Легендарный среднемоторный суперкар с атмосферным V10
            </p>

            <div className="section-label">Характеристики</div>
            <div className="specs-list">
              {CAR_SPECS.map((spec) => (
                <div key={spec.key} className="spec-row">
                  <span className="spec-key">{spec.key}</span>
                  <span className="spec-val">{spec.value}</span>
                </div>
              ))}
            </div>

            <div className="color-label">Цвет: {selectedColor.name}</div>
            <div className="color-swatches">
              {CAR_COLORS.map((color) => (
                <button
                  key={color.name}
                  type="button"
                  title={color.name}
                  className={`swatch ${selectedColor.name === color.name ? 'active' : ''}`}
                  style={{ backgroundColor: color.hex }}
                  onClick={() => handleColorSelect(color)}
                />
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export default App;
