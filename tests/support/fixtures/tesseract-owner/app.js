(function () {
  'use strict';

  const canvas = document.getElementById('tesseract');
  const playPause = document.getElementById('playPause');
  const reset = document.getElementById('reset');
  const counts = document.getElementById('counts');
  const status = document.getElementById('status');
  const vertices = [];
  const edges = [];

  // Each of the four bits independently chooses -1 or +1.
  for (let mask = 0; mask < 16; mask += 1) {
    vertices.push([0, 1, 2, 3].map(function (axis) {
      return (mask & (1 << axis)) ? 1 : -1;
    }));
  }
  for (let a = 0; a < vertices.length; a += 1) {
    for (let b = a + 1; b < vertices.length; b += 1) {
      let differences = 0;
      for (let axis = 0; axis < 4; axis += 1) {
        if (vertices[a][axis] !== vertices[b][axis]) differences += 1;
      }
      if (differences === 1) edges.push([a, b]);
    }
  }
  window.TESSERACT = { vertexCount: vertices.length, edgeCount: edges.length };
  counts.textContent = 'Vertices: ' + vertices.length + ', Edges: ' + edges.length;

  const context = canvas.getContext('2d');
  if (!context) {
    status.textContent = 'Canvas2D is unavailable in this browser.';
    playPause.disabled = true;
    reset.disabled = true;
    return;
  }

  const initialAngles = [0.36, 0.24, 0.18];
  let angles = initialAngles.slice();
  let playing = true;
  let previousTime = null;

  function rotate(point, a, b, angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const first = point[a];
    const second = point[b];
    point[a] = first * cosine - second * sine;
    point[b] = first * sine + second * cosine;
  }

  function project(vertex) {
    const point = vertex.slice();
    rotate(point, 0, 3, angles[0]); // XW
    rotate(point, 1, 2, angles[1]); // YZ
    rotate(point, 2, 3, angles[2]); // ZW
    // Rotations preserve radius 2. Both camera distances keep poles away.
    const perspective4 = 4 / (4 - point[3]);
    const x = point[0] * perspective4;
    const y = point[1] * perspective4;
    const z = point[2] * perspective4;
    const perspective3 = 6 / (6 - z);
    return {
      x: canvas.width / 2 + x * perspective3 * 92,
      y: canvas.height / 2 - y * perspective3 * 92,
      depth: z,
      size: 2.7 * perspective3
    };
  }

  function draw() {
    context.fillStyle = '#0c1423';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const points = vertices.map(project);
    // Paint far edges first, with depth-encoded opacity.
    const orderedEdges = edges.slice().sort(function (a, b) {
      return (points[a[0]].depth + points[a[1]].depth) -
        (points[b[0]].depth + points[b[1]].depth);
    });
    context.lineWidth = 1.6;
    orderedEdges.forEach(function (edge) {
      const a = points[edge[0]];
      const b = points[edge[1]];
      const opacity = Math.max(0.25, Math.min(0.95, 0.6 + (a.depth + b.depth) * 0.075));
      context.strokeStyle = 'rgba(118, 224, 213, ' + opacity + ')';
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    });
    points.slice().sort(function (a, b) { return a.depth - b.depth; }).forEach(function (point) {
      context.fillStyle = '#d8fff7';
      context.beginPath();
      context.arc(point.x, point.y, point.size, 0, Math.PI * 2);
      context.fill();
    });
  }

  playPause.addEventListener('click', function () {
    playing = !playing;
    previousTime = null;
    playPause.textContent = playing ? 'Pause' : 'Play';
    playPause.setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation');
  });
  reset.addEventListener('click', function () {
    angles = initialAngles.slice();
    previousTime = null;
    draw();
  });

  function frame(time) {
    if (playing && previousTime !== null) {
      const seconds = Math.min((time - previousTime) / 1000, 0.05);
      angles[0] = (angles[0] + seconds * 0.32) % (Math.PI * 2);
      angles[1] = (angles[1] + seconds * 0.21) % (Math.PI * 2);
      angles[2] = (angles[2] + seconds * 0.27) % (Math.PI * 2);
    }
    previousTime = time;
    draw();
    window.requestAnimationFrame(frame);
  }
  draw();
  window.requestAnimationFrame(frame);
}());
