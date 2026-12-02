import * as THREE from "three";
import { SWIM } from "../config/tuning.js";

const SCREEN_NORMAL = new THREE.Vector3(0, 0, 1);
const LONG_AXIS = new THREE.Vector3(1, 0, 0);
const headingQuaternion = new THREE.Quaternion();
const rollQuaternion = new THREE.Quaternion();
const LEVEL_EPSILON = 0.05;

const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

function rollFor(heading, current) {
  const horizontal = Math.cos(heading);
  if (horizontal < -LEVEL_EPSILON) return Math.PI;
  if (horizontal > LEVEL_EPSILON) return 0;
  return current;
}

function approach(value, target, maxStep) {
  const delta = target - value;
  return Math.abs(delta) <= maxStep ? target : value + Math.sign(delta) * maxStep;
}

/**
 * Orientation of a swimming model in the 2D play plane (spec/cat.md).
 *
 * The heading (screen radians: 0 = right, +PI/2 = down) turns the model around the screen normal
 * toward its travel direction. A roll around the model's long axis keeps the belly toward the seabed,
 * so a swimmer heading left is rolled 180 degrees instead of swimming on its back.
 * Models must face +X with their up side on +Y (ThreeWorld.makeModel normalizes them).
 */
export default class SwimOrientation {
  constructor(heading = 0) {
    this.heading = wrapAngle(heading);
    this.rollTarget = rollFor(this.heading, 0);
    this.roll = this.rollTarget;
  }

  snap(heading) {
    this.heading = wrapAngle(heading);
    this.rollTarget = rollFor(this.heading, this.rollTarget);
    this.roll = this.rollTarget;
  }

  update(deltaSeconds, targetHeading, turnRate = SWIM.turnRate) {
    let delta = wrapAngle(targetHeading - this.heading);
    // A full reversal swings the nose over the top (screen up), like a swimmer turning around.
    if (Math.abs(delta) > Math.PI - 1e-3) delta = Math.cos(this.heading) < 0 ? Math.PI : -Math.PI;
    this.heading = wrapAngle(this.heading + Math.sign(delta) * Math.min(Math.abs(delta), turnRate * deltaSeconds));
    this.rollTarget = rollFor(this.heading, this.rollTarget);
    this.roll = approach(this.roll, this.rollTarget, SWIM.rollRate * deltaSeconds);
  }

  apply(object3d) {
    // The game plane's Y axis points down while Three.js Y points up, so the screen heading is negated.
    headingQuaternion.setFromAxisAngle(SCREEN_NORMAL, -this.heading);
    rollQuaternion.setFromAxisAngle(LONG_AXIS, this.roll);
    object3d.quaternion.multiplyQuaternions(headingQuaternion, rollQuaternion);
  }
}
