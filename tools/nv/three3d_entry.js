/* Окно 3D-просмотра: сборка assets/vendor/three3d.min.js —
   npm i --prefix /tmp/occ three@0.187.0 esbuild && NODE_PATH=/tmp/occ/node_modules /tmp/occ/node_modules/.bin/esbuild tools/nv/three3d_entry.js --bundle --minify --format=iife --outfile=assets/vendor/three3d.min.js
   (и добавить в начало файла строку с лицензией three.js). */
import { Scene, Color, WebGLRenderer, PerspectiveCamera, HemisphereLight, DirectionalLight, Box3, Vector3, SRGBColorSpace, ACESFilmicToneMapping, EdgesGeometry, LineSegments, LineBasicMaterial, MeshStandardMaterial, Raycaster, Vector2, BufferGeometry, Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
window.ESQ3D = { Scene, Color, WebGLRenderer, PerspectiveCamera, HemisphereLight, DirectionalLight, Box3, Vector3, SRGBColorSpace, ACESFilmicToneMapping, EdgesGeometry, LineSegments, LineBasicMaterial, MeshStandardMaterial, Raycaster, Vector2, BufferGeometry, Group, GLTFLoader, OrbitControls, MeshoptDecoder };
