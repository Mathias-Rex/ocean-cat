import { BOAT, BUBBLES, WORLD } from "../config/tuning.js";
import { menuSharkPatrolBounds, menuSharkSlots } from "../world/enemySpawns.js";
import ThreeWorld from "../world/ThreeWorld.js";
import WorldObjectRegistry from "../world/WorldObjectRegistry.js";
import { layoutDecorations } from "../world/decorationLayout.js";
import CollisionSystem from "../systems/CollisionSystem.js";
import {
  BubbleEntity,
  BoatEntity,
  EnvironmentEntity,
  SeabedDecorationEntity,
  SharkEntity,
} from "../entities/Actors.js";

/**
 * Builds the shared ocean scenery on a scene: renderer and camera (ThreeWorld), entity registry, collision
 * system, procedural environment, seabed decorations, the rocking boat and rising bubbles.
 *
 * Both the main menu (live backdrop) and the game use it. Gameplay objects (cat, trash, enemies) are added
 * by the game scene afterwards. Each call creates everything anew; destroyOceanStage tears it down.
 *
 * Entities read `scene.state.elapsedSeconds` (boat rocking, bubbles), `scene.cameraX/Y` and
 * `scene.coverTargets()` (decoration fading), so the scene must provide them before its first update.
 */
export function buildOceanStage(scene, models, { showHitboxes = false } = {}) {
  scene.worldView = new ThreeWorld(
    document.querySelector("#world-canvas"),
    models,
    document.querySelector("#depth-shade"),
  );
  scene.worldObjects = new WorldObjectRegistry();
  scene.collisionSystem = new CollisionSystem(scene.worldView, scene.worldObjects, { showHitboxes });
  scene.environment = new EnvironmentEntity(scene);
  for (const placement of layoutDecorations({ boatX: BOAT.x })) {
    new SeabedDecorationEntity(
      scene,
      placement.kind,
      placement.x,
      placement.renderZ,
      placement.scale,
      placement.rotationY,
      placement.shade,
    );
  }
  scene.boat = new BoatEntity(scene, BOAT.x, WORLD.surfaceY);
  for (let i = 0; i < BUBBLES.count; i += 1) {
    const x = Math.random() * WORLD.width;
    const y = WORLD.surfaceY + 80 + Math.random() * (WORLD.seabedY - WORLD.surfaceY - 100);
    new BubbleEntity(scene, x, y, BUBBLES.minRadius + Math.random() * (BUBBLES.maxRadius - BUBBLES.minRadius));
  }
}

export function destroyOceanStage(scene) {
  scene.worldObjects?.destroyAll();
  scene.worldView?.destroy();
  scene.worldView = null;
}

/**
 * A few sharks patrolling the menu backdrop: inside the visible starting screen band, turning around a
 * little outside the screen edges so they keep crossing the view. They never chase (there is no cat).
 */
export function spawnMenuSharks(scene, random = Math.random) {
  const patrolBounds = menuSharkPatrolBounds();
  return menuSharkSlots(random).map((slot) => new SharkEntity(scene, slot.x, slot.y, { patrolBounds }));
}
