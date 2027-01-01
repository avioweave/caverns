import * as THREE from 'three';

// Tour-vs-spelunk access barrier: a REAL, visible 3D prop (two posts + a sagging
// chain/rope line, plus a small "Cave closed beyond this point" sign blank), not an
// invisible collision wall. Modeled on real show-cave practice (Mammoth Cave/Luray-
// style developed routes keep off-route galleries visible but physically barred with
// exactly this kind of stanchion-and-rope or small gate, so a visitor can see the wild
// cave continues without being able to walk into it).
//
// `setOpen(bool)` swings the chain down/aside and rotates a small gate leaf so the
// same prop can represent "closed to tour visitors" (tour mode) vs "open" (spelunk /
// combined modes, where the off-route passage is legitimately walkable).

const POST_MAT = () => new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.55, metalness: 0.5 });
const CHAIN_MAT = () => new THREE.MeshStandardMaterial({ color: 0x8c8f93, roughness: 0.4, metalness: 0.75 });
const SIGN_MAT = () => new THREE.MeshStandardMaterial({ color: 0xf2e9c9, roughness: 0.6 });

/**
 * Build a barrier gate prop spanning `width` metres, facing +Z by default (rotate the
 * returned group to orient it across a branch mouth).
 *
 * @param {object} [opts]
 * @param {number} [opts.width=1.6]
 * @param {number} [opts.height=0.95]
 * @param {boolean} [opts.open=false]
 */
export function makeBarrierGate(opts = {}) {
  const { width = 1.6, height = 0.95 } = opts;
  const group = new THREE.Group();
  const postGeom = new THREE.CylinderGeometry(0.035, 0.04, height, 10);
  const posts = [];
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeom, POST_MAT());
    post.position.set(side * width / 2, height / 2, 0);
    post.castShadow = true;
    group.add(post);
    posts.push(post);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), POST_MAT());
    cap.position.set(side * width / 2, height, 0);
    group.add(cap);
  }

  // Sagging chain: a catenary-ish curve between the two posts, built from small link
  // cylinders so it reads as a chain, not a single bar.
  const linkCount = 14;
  const chainMat = CHAIN_MAT();
  const links = [];
  const sag = height * 0.22;
  for (let i = 0; i <= linkCount; i++) {
    const u = i / linkCount;
    const x = (u - 0.5) * (width - 0.08);
    const y = height - sag * (1 - (2 * u - 1) ** 2);
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.009, 6, 10), chainMat);
    link.position.set(x, y, 0);
    link.rotation.z = Math.PI / 2;
    link.rotation.y = (i % 2) * (Math.PI / 2);
    group.add(link);
    links.push(link);
  }

  // Blank "Cave closed beyond this point"-shaped sign (intentionally no invented venue
  // copy baked into geometry — same convention as the entryway's blank signboard).
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), SIGN_MAT());
  sign.position.set(0, height * 0.62, 0.02);
  group.add(sign);

  group.userData.barrier = {
    open: false,
    setOpen(value) {
      group.userData.barrier.open = value;
      // Closed: chain spans taut between posts at rest height. Open: chain drops to
      // hang from one post only (visually "unclipped"), clearly out of the way.
      for (const [i, link] of links.entries()) {
        const u = i / linkCount;
        if (value) {
          link.position.set(-width / 2 + 0.04, height - u * (height - 0.08), 0.01);
          link.visible = i < linkCount * 0.6; // chain pools near the post, not a taut span
        } else {
          const x = (u - 0.5) * (width - 0.08);
          const y = height - sag * (1 - (2 * u - 1) ** 2);
          link.position.set(x, y, 0);
          link.visible = true;
        }
      }
      sign.visible = !value; // the sign about closure is moot once it's genuinely open
    },
  };
  group.userData.width = width;
  group.userData.height = height;
  return group;
}
