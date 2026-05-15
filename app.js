(function () {
  'use strict';

  var statusEl = document.getElementById('status');
  var fileInput = document.getElementById('fileInput');
  var dropZone = document.getElementById('dropZone');
  var canvas = document.getElementById('canvas');
  var btnScreenshot = document.getElementById('btnScreenshot');
  var btnDownload = document.getElementById('btnDownload');
  var preview = document.getElementById('preview');

  var occt = null;
  var scene = null;
  var camera = null;
  var renderer = null;
  var meshGroup = null;
  var lastScreenshotDataUrl = null;
  var currentMaterial = null;
  var _box = new THREE.Box3();
  var _center = new THREE.Vector3();
  var _dim = new THREE.Vector3();
  var _resizeTimer = 0;

  function setStatus(msg, type) {
    statusEl.textContent = msg;
    statusEl.className = type === 'error' ? 'error' : type === 'success' ? 'success' : '';
  }

  function buildThreeMesh(geometryMesh, material) {
    var geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(geometryMesh.attributes.position.array, 3)
    );
    var hasNormals = geometryMesh.attributes.normal && geometryMesh.attributes.normal.array;
    if (hasNormals) {
      geometry.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(geometryMesh.attributes.normal.array, 3)
      );
    }
    if (geometryMesh.index && geometryMesh.index.array) {
      geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(geometryMesh.index.array), 1));
    }
    if (!hasNormals) geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, material);
  }

  function centerAndFitCamera(group, camera) {
    if (!group || group.children.length === 0) return;
    _box.setFromObject(group);
    _box.getCenter(_center);
    _box.getSize(_dim);
    var maxDim = Math.max(_dim.x, _dim.y, _dim.z, 1);
    var distance = maxDim * 1.2;
    camera.position.set(_center.x + distance, _center.y + distance, _center.z + distance);
    camera.lookAt(_center);
    camera.up.set(0, 1, 0);
    if (camera.left !== undefined) {
      var half = maxDim * 0.8;
      camera.left = -half;
      camera.right = half;
      camera.top = half;
      camera.bottom = -half;
      camera.near = 0.1;
      camera.far = distance * 4;
      camera.updateProjectionMatrix();
    }
  }

  function initThree() {
    var container = canvas.parentElement;
    var width = container.clientWidth;
    var height = container.clientHeight;
    var aspect = width / height;
    var size = Math.max(width, height) * 0.5;
    camera = new THREE.OrthographicCamera(
      -size * aspect, size * aspect,
      size, -size,
      0.1, 10000
    );
    camera.position.set(1, 1, 1).normalize().multiplyScalar(500);
    camera.lookAt(0, 0, 0);
    camera.up.set(0, 1, 0);

    scene = new THREE.Scene();
    scene.background = null; // transparent

    var ambient = new THREE.AmbientLight(0xffffff, 0.45);
    scene.add(ambient);
    var dir1 = new THREE.DirectionalLight(0xffffff, 0.85);
    dir1.position.set(1, 1, 1).normalize();
    scene.add(dir1);
    var dir2 = new THREE.DirectionalLight(0xffffff, 0.35);
    dir2.position.set(-1, 0.5, -0.5).normalize();
    scene.add(dir2);

    meshGroup = new THREE.Group();
    scene.add(meshGroup);

    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0); // transparent clear
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
  }

  function render() {
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);
  }

  function clearModel() {
    if (!meshGroup) return;
    if (currentMaterial) {
      currentMaterial.dispose();
      currentMaterial = null;
    }
    while (meshGroup.children.length) {
      var child = meshGroup.children[0];
      meshGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
    lastScreenshotDataUrl = null;
    preview.innerHTML = '';
    btnDownload.disabled = true;
  }

  function loadStepFile(file) {
    if (!occt) {
      setStatus('STEP engine still loading. Try again in a moment.', 'error');
      return;
    }
    clearModel();
    setStatus('Loading ' + file.name + '…');
    var reader = new FileReader();
    reader.onload = function () {
      var buffer = new Uint8Array(reader.result);
      try {
        var result = occt.ReadStepFile(buffer, null);
        if (!result || !result.meshes || result.meshes.length === 0) {
          setStatus('No geometry found in this STEP file.', 'error');
          return;
        }
        var color = 0xffc52b;
        currentMaterial = new THREE.MeshPhongMaterial({
          color: color,
          emissive: color,
          emissiveIntensity: 0.1,
          flatShading: false,
          shininess: 30,
          specular: 0x444444
        });
        for (var i = 0; i < result.meshes.length; i++) {
          meshGroup.add(buildThreeMesh(result.meshes[i], currentMaterial));
        }
        centerAndFitCamera(meshGroup, camera);
        render();
        btnScreenshot.disabled = false;
        setStatus('Model loaded. Click "Take isometric screenshot" to capture.', 'success');
      } catch (e) {
        setStatus('Failed to read STEP file: ' + (e.message || e), 'error');
      }
    };
    reader.onerror = function () {
      setStatus('Could not read file.', 'error');
    };
    reader.readAsArrayBuffer(file);
  }

  function takeScreenshot() {
    if (!renderer || !meshGroup || meshGroup.children.length === 0) return;
    render();
    var dataUrl = renderer.domElement.toDataURL('image/png');
    lastScreenshotDataUrl = dataUrl;
    preview.innerHTML = '<img src="' + dataUrl + '" alt="Isometric screenshot">';
    btnDownload.disabled = false;
    setStatus('Screenshot captured. You can download it below.', 'success');
  }

  function downloadScreenshot() {
    if (!lastScreenshotDataUrl) return;
    var a = document.createElement('a');
    a.href = lastScreenshotDataUrl;
    a.download = 'isometric-screenshot.png';
    a.click();
  }

  function onResize() {
    if (!renderer || !camera) return;
    clearTimeout(_resizeTimer);
    _resizeTimer = setTimeout(function () {
      _resizeTimer = 0;
      var container = canvas.parentElement;
      var w = container.clientWidth;
      var h = container.clientHeight;
      renderer.setSize(w, h);
      var aspect = w / h;
      var size = Math.max(w, h) * 0.5;
      camera.left = -size * aspect;
      camera.right = size * aspect;
      camera.top = size;
      camera.bottom = -size;
      camera.updateProjectionMatrix();
      if (meshGroup && meshGroup.children.length > 0) {
        centerAndFitCamera(meshGroup, camera);
      }
      render();
    }, 100);
  }

  dropZone.addEventListener('click', function (e) {
    if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'LABEL') {
      fileInput.click();
    }
  });
  dropZone.addEventListener('dragover', function (e) {
    e.preventDefault();
    dropZone.classList.add('dragover');
  });
  dropZone.addEventListener('dragleave', function () {
    dropZone.classList.remove('dragover');
  });
  dropZone.addEventListener('drop', function (e) {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    var files = e.dataTransfer.files;
    if (files.length && /\.(step|stp)$/i.test(files[0].name)) {
      loadStepFile(files[0]);
    } else {
      setStatus('Please drop a .step or .stp file.', 'error');
    }
  });
  fileInput.addEventListener('change', function () {
    if (fileInput.files.length) {
      loadStepFile(fileInput.files[0]);
    }
  });
  btnScreenshot.addEventListener('click', takeScreenshot);
  btnDownload.addEventListener('click', downloadScreenshot);
  window.addEventListener('resize', onResize);

  initThree();
  setStatus('Loading STEP engine (WASM)…');

  var loader = typeof occtimportjs !== 'undefined' ? occtimportjs : (typeof OcctImportJs !== 'undefined' ? OcctImportJs : null);
  if (!loader) {
    setStatus('occt-import-js not found. Ensure the script is loaded.', 'error');
    return;
  }
  loader().then(function (api) {
    occt = api;
    setStatus('Ready. Upload a .step or .stp file.');
  }).catch(function (err) {
    setStatus('Failed to load STEP engine: ' + (err.message || err), 'error');
  });
})();
