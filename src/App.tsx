import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x222222);

    const camera = new THREE.PerspectiveCamera(
      75,
      container.clientWidth / container.clientHeight,
      0.1,
      1000
    );
    camera.position.set(4, 2.2, 5.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Студийный свет со всех сторон
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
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

    let isCancelled = false;
    let loadedObject: THREE.Group | null = null;
    const objLoader = new OBJLoader();
    objLoader.load(
      'cartrera_mii.obj',
      (obj) => {
        if (isCancelled) return;

        // Удаляем служебные виджеты рига (лишние точки вокруг машины)
        const rigWidgets: THREE.Object3D[] = [];
        obj.traverse((child) => {
          if (child.name.startsWith('WGT-CarRig')) {
            rigWidgets.push(child);
          }
        });
        rigWidgets.forEach((w) => w.parent?.remove(w));

        // Назначаем цвета по именам материалов из OBJ
        const materialColors: Record<
          string,
          { color: number; specular?: number; shininess?: number; opacity?: number }
        > = {
          Body: { color: 0xc8102e, specular: 0xffffff, shininess: 90 },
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
            mat.needsUpdate = true;
          });
        });

        // Автомасштаб и центрирование модели
        const box = new THREE.Box3().setFromObject(obj);
        const maxDim = Math.max(...box.getSize(new THREE.Vector3()).toArray());
        if (maxDim > 0) obj.scale.setScalar(5 / maxDim);

        obj.updateMatrixWorld(true);
        const center = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
        obj.position.sub(center);

        loadedObject = obj;
        scene.add(obj);
        setIsLoading(false);
      },
      undefined,
      () => {
        if (!isCancelled) setIsLoading(false);
      }
    );

    const handleResize = () => {
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', handleResize);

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
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
      if (loadedObject) scene.remove(loadedObject);
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      {isLoading && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#222222',
            zIndex: 10,
          }}
        >
          <div className="loader" />
        </div>
      )}
    </div>
  );
}

export default App;