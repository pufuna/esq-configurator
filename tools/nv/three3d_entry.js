/* Окно 3D-просмотра: сборка assets/vendor/three3d.min.js — python3 tools/nv/build.py three
   (three@0.187.0 и esbuild ставятся сами, строка с лицензией three.js добавляется в начало файла). */
import { Scene, Color, WebGLRenderer, PerspectiveCamera, HemisphereLight, DirectionalLight, Box3, Vector3, SRGBColorSpace, ACESFilmicToneMapping, EdgesGeometry, LineSegments, LineBasicMaterial, MeshStandardMaterial, Raycaster, Vector2, BufferGeometry, Group, MeshBasicMaterial, RingGeometry, CircleGeometry, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
window.ESQ3D = { Scene, Color, WebGLRenderer, PerspectiveCamera, HemisphereLight, DirectionalLight, Box3, Vector3, SRGBColorSpace, ACESFilmicToneMapping, EdgesGeometry, LineSegments, LineBasicMaterial, MeshStandardMaterial, Raycaster, Vector2, BufferGeometry, Group, MeshBasicMaterial, RingGeometry, CircleGeometry, Mesh, GLTFLoader, OrbitControls, MeshoptDecoder };
