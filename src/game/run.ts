import {
  arc,
  clamp,
  itemX,
  makeCourse,
  PLAYER_LIMIT,
  RAMP_HEIGHT,
  RAMP_TIME,
  type Course,
  type ItemKind,
  type Race,
} from './course'
import { JUMP_HEIGHT, JUMP_TIME } from './flight'
import { obstacle } from './hazards'
import { SECOND_SHOAL, stageHearts } from './levels'
export { JUMP_HEIGHT, JUMP_TIME } from './flight'

export const ENERGY = 18
export const BOOST_TIME = 2.65
export const DASH_TIME = 1.28
export const SHORT_DASH = 0.76
export const GIANT_TIME = 2.32
export const CHEST_COINS = 10
export const gemPoints = (n: number) => (n === 3 ? 450 : n * 150)
export const gemCount = (mask: number) =>
  Number(!!(mask & 1)) + Number(!!(mask & 2)) + Number(!!(mask & 4))
export const STEP = 1 / 120
export const WAVE_BONUS = 150

export type Feedback =
  | { kind: 'coin'; x: number; y: number; chain: number }
  | {
      kind:
        | 'jump'
        | 'launch'
        | 'land'
        | 'boost'
        | 'ring'
        | 'perfect'
        | 'double'
        | 'crash'
        | 'smash'
        | 'flung'
        | 'clear'
        | 'fail'
        | 'wave'
        | 'gem'
        | 'chest'
        | 'fever'
        | 'strike'
        | 'ko'
        | 'rush'
        | 'warning'
      x: number
      y: number
    }
export type Outcome = 'racing' | 'clear' | 'fail' | 'banked'

export class Run {
  course: Course
  wave = 1
  private completedDistance = 0
  readonly feedback: Feedback[] = []
  age = 0
  x = 0
  targetX = 0
  steer = 0
  distance = 0
  speed = 0
  height = 0
  jumpProgress = 0
  flying = false
  trick = false
  hits = 0
  guard = 0
  coins = 0
  charge = 0
  boost = 0
  chain = 0
  maxChain = 0
  perfects = 0
  rings = 0
  gems = 0
  chests = 0
  smashes = 0
  giant = false
  rushing = false
  lastStrike = -10
  strikeX = 0
  bossEscaped = false
  lastCrash?: ItemKind
  lastMistake?: 'early' | 'late' | 'pad' | 'double'
  sinceImpact = Infinity
  rescueAt = -Infinity
  private lastLanding = -Infinity
  private clearedRow = -Infinity
  private firstCrest = -Infinity
  private warnedAt = -10
  bonuses = 0
  jumps = 0
  outcome: Outcome = 'racing'
  // Old objects stay around long enough for the renderer to let them travel
  // behind the camera. Only the small leading window is collision-tested.
  firstVisible = 0
  private stepCarry = 0
  private jumpStart = 0
  private readyJump = 0
  private jumpOffset = 0
  private chainTime = 0

  constructor(
    race: Race,
    readonly guest = false,
  ) {
    this.course = makeCourse(race)
  }
  get progress() {
    return this.distance / this.course.length
  }
  get maxLives() {
    return stageHearts(this.course.stage)
  }
  get lives() {
    return this.maxLives - this.hits
  }
  private get recoveryTime() {
    return this.maxLives === 3 ? 1.7 : 0.94
  }
  get metres() {
    return Math.floor(this.completedDistance + this.distance)
  }
  get score() {
    return this.metres + this.bonuses
  }
  get stars() {
    if (this.outcome !== 'clear') return 0
    return 1 + Number(!this.hits) + Number(this.goalMet)
  }
  get goalValue() {
    switch (this.course.stage?.goal) {
      case 'gems':
        return gemCount(this.gems)
      case 'smashes':
        return this.smashes
      case 'rings':
        return this.rings
      case 'jumps':
        return this.perfects
      case 'chests':
        return this.chests
      case 'streak':
        return this.maxChain
      default:
        return this.coins
    }
  }
  get goalTarget() {
    return this.course.stage?.target ?? this.course.target
  }
  get goalMet() {
    return this.goalValue >= this.goalTarget
  }
  get bossHealth() {
    return Math.max(0, (this.course.stage?.health ?? 0) - this.rings)
  }
  get boostTime() {
    if (this.giant) return GIANT_TIME
    if (!this.course.stage) return BOOST_TIME
    return this.maxLives === 3 ? DASH_TIME : SHORT_DASH
  }
  get nominal() {
    return this.distance / this.course.speed
  }
  get inBurst() {
    return this.boost > 0
  }
  get rainbow() {
    return this.gems === 7
  }

  aim(x: number) {
    this.targetX = clamp(x, -PLAYER_LIMIT, PLAYER_LIMIT)
  }
  bank() {
    if (this.course.race.mode !== 'endless' || this.outcome !== 'racing' || !this.score) return false
    this.outcome = 'banked'
    return true
  }
  jump() {
    if (this.outcome !== 'racing') return
    if (this.flying) {
      if (this.jumpProgress > 0.8) this.readyJump = 0.155
    } else this.launch(false)
  }

  private cue(kind: Exclude<Feedback['kind'], 'coin'>, x = this.x, y = this.height) {
    this.feedback.push({ kind, x, y })
  }
  private launch(ramp: boolean) {
    this.readyJump = 0
    this.flying = true
    this.trick = ramp
    this.jumpOffset = ramp ? Math.max(this.height, 0.57) : 0
    this.jumpStart = this.distance
    this.jumpProgress = 0
    if (!ramp) ++this.jumps
    this.cue(ramp ? 'launch' : 'jump')
  }
  private power(n: number) {
    if (this.inBurst) return
    this.charge += n
    if (this.charge >= ENERGY) {
      this.charge = 0
      this.boost = this.boostTime
      this.cue('boost')
    }
  }
  private pick(x: number, y: number) {
    this.coins++
    this.chain++
    this.chainTime = 1.05
    this.maxChain = Math.max(this.chain, this.maxChain)
    const value = (this.inBurst ? 20 : 10) + Math.min(10, Math.floor(this.chain / 5) * 2)
    this.bonuses += value * (this.rainbow ? 2 : 1)
    this.feedback.push({ kind: 'coin', x, y, chain: this.chain })
    this.power(1)
  }

  private collide() {
    const { items, speed } = this.course
    while (this.firstVisible < items.length && items[this.firstVisible].d < this.distance - 14)
      this.firstVisible++
    for (let i = this.firstVisible; i < items.length; ++i) {
      const it = items[i]
      const ahead = it.d - this.distance
      if (ahead > speed * 1.56) break
      if (it.used || it.passed || ahead < -3.72) continue
      if (
        (it.kind === 'tentacle' || (it.kind === 'breaker' && it.crest !== 'second')) &&
        ahead > 0 &&
        it.d > this.warnedAt
      ) {
        this.warnedAt = it.d
        this.cue('warning')
      }
      if (it.kind !== 'spinner' && it.kind !== 'vortex' && (ahead > 1.34 || ahead < -1.45)) continue
      const x = itemX(it, this.distance)
      const dx = Math.abs(this.x - x)
      const dy = Math.abs(this.height + 0.82 - it.y)
      if (it.kind === 'coin') {
        if (this.inBurst || (dx < 1.08 && dy < 1.24 && ahead < 0.9)) {
          it.used = true
          this.pick(x, it.y)
        }
      } else if (it.kind === 'gem') {
        // Magnets cannot collect diamonds. The high ones require a jump,
        // even if the duck is invincible at the time.
        if (dx < 1.13 && ahead < 0.78 && ahead > -0.85 && (it.y < 1.3 || dy < 1.03)) {
          it.used = true
          this.gems |= it.bit ?? 1
          this.bonuses += gemPoints(gemCount(this.gems))
          this.cue('gem', x, it.y)
        }
      } else if (it.kind === 'chest') {
        if (dx < 1.24 && ahead < 0.86 && ahead > -0.72) {
          it.used = true
          this.chests++
          this.coins += CHEST_COINS
          this.bonuses += 250
          this.cue('chest', x, it.y)
        }
      } else if (it.kind === 'booster') {
        if (dx < 1.37 && ahead < 1.1 && ahead > -0.63) {
          it.passed = true
          this.giant = true
          this.boost = GIANT_TIME
          this.cue('fever', x, 0.6)
        } else if (ahead <= -0.63) {
          it.passed = true
          this.rescueAt = it.d / speed + SECOND_SHOAL
        }
      } else if (it.kind === 'ring') {
        if (dx < 1.2 && dy < 1.2 && ahead < 0.66) {
          it.used = true
          this.bonuses += 120
          const strike = this.bossHealth > 0
          this.rings++
          if (strike) {
            this.lastStrike = this.age
            this.strikeX = this.x
            this.bonuses += 180
            this.cue('strike', x, it.y)
            if (!this.bossHealth) {
              this.bonuses += 600
              this.cue('ko', x, it.y)
              // A knockout turns the remaining defences into a victory lap.
              // Keep the spare hoop and every remaining collectible.
              for (let j = i + 1; j < items.length; j++) {
                const other = items[j]
                if (
                  ['puffer', 'bar', 'tentacle', 'bumper', 'breaker', 'vortex', 'spinner'].includes(
                    other.kind,
                  )
                )
                  other.used = true
              }
            }
          } else this.cue('ring', x, it.y)
          this.power(4)
        }
      } else if (it.kind === 'ramp') {
        if (dx < 1.32 && ahead < 0.25 && ahead > -0.6) {
          it.passed = true
          this.launch(true)
        }
      } else {
        if (
          it.kind === 'vortex' &&
          !this.inBurst &&
          this.height < 0.42 &&
          ahead > 0 &&
          ahead < 5.4 &&
          dx < 2.71
        ) {
          const tug = (1 - dx / 2.71) * (1 - ahead / 5.4) * 11
          this.x = clamp(this.x + Math.sign(x - this.x) * tug * STEP, -PLAYER_LIMIT, PLAYER_LIMIT)
        }
        const clearance = obstacle(it, ahead, this.x - x, speed, this.giant)
        if (clearance < 0) continue
        if (this.giant && it.kind === 'puffer') {
          // A single impact sends the whole school flying. One hit sound
          // per row, separate positions for the flying fish and their sparks.
          let count = 0
          for (let j = this.firstVisible; j < items.length && items[j].d <= it.d; j++) {
            const other = items[j]
            if (other.d !== it.d || other.kind !== 'puffer' || other.used || other.passed) continue
            other.used = true
            count++
            this.cue('flung', itemX(other, this.distance), other.y)
          }
          this.smashes += count
          this.bonuses += 60 * count
          this.cue('smash', x, it.y)
        } else if (this.inBurst && (this.giant || this.height <= clearance)) {
          it.used = true
          this.smashes++
          this.bonuses += 60
          this.cue('smash', x, it.y)
        } else if (this.height > clearance) {
          if (ahead <= 0 || it.kind === 'spinner') {
            it.passed = true
            // Touching the seam between two neighbouring poles is one pass.
            if (it.d === this.clearedRow) continue
            this.clearedRow = it.d
            this.perfects++
            this.bonuses += 45
            if (it.crest === 'first') this.firstCrest = this.jumpStart
            this.cue(
              it.crest === 'second' && this.firstCrest === this.jumpStart ? 'double' : 'perfect',
              x,
              it.y,
            )
          }
        } else if (this.guard <= 0) {
          it.used = true
          this.hits++
          this.lastCrash = it.kind
          this.lastMistake = undefined
          if (Math.abs(this.nominal - this.rescueAt) < 1.65) this.lastMistake = 'pad'
          else if (it.crest && !this.flying && this.age - this.lastLanding > 0.22)
            this.lastMistake = 'double'
          else if (clearance < JUMP_HEIGHT) {
            if (this.flying) this.lastMistake = this.jumpProgress < 0.5 ? 'late' : 'early'
            else if (this.age - this.lastLanding <= 0.22) this.lastMistake = 'early'
          }
          this.sinceImpact = 0
          this.guard = this.recoveryTime
          this.chain = 0
          this.cue('crash', x, it.y)
          if (this.lives <= 0) {
            this.outcome = 'fail'
            this.cue('fail')
            return
          }
        }
      }
    }
  }
  private nextWave() {
    const { length, speed, race } = this.course
    this.completedDistance += length
    this.clearedRow = -Infinity
    this.bonuses += WAVE_BONUS
    this.distance = 0
    this.firstVisible = 0
    this.course = makeCourse(race, ++this.wave)
    if (this.flying) this.jumpStart = ((this.jumpStart - length) * this.course.speed) / speed
    this.cue('wave')
  }
  private step(dt: number) {
    this.age += dt
    this.sinceImpact += dt
    this.guard = Math.max(0, this.guard - dt)
    // A dash must not drop protection in the middle of a landing or obstacle.
    if (this.boost > 0 && this.boost <= dt) {
      const coast = this.giant || this.maxLives === 3 ? 0.5 : 0.22
      this.guard = Math.max(this.guard, coast)
    }
    this.boost = Math.max(0, this.boost - dt)
    if (!this.boost) this.giant = false
    this.readyJump = Math.max(0, this.readyJump - dt)
    this.chainTime = Math.max(0, this.chainTime - dt)
    if (!this.chainTime) this.chain = 0
    const move = clamp((this.targetX - this.x) * 17, -15, 15)
    this.x += move * dt
    this.steer += (move / 15 - this.steer) * (1 - Math.exp(-10 * dt))
    const spans = this.course.stage?.rush
    if (spans) {
      const now = this.nominal
      const rushing = spans.some(([a, b]) => now >= a && now < b)
      if (rushing && !this.rushing) this.cue('rush')
      this.rushing = rushing
    }
    const factor = this.giant
      ? 1.4
      : this.inBurst
        ? this.course.stage
          ? 1.21
          : 1.38
        : this.sinceImpact < (this.maxLives === 3 ? 0.48 : 0.4)
          ? 0.64
          : this.rushing
            ? 1.22
            : 1
    this.speed += (this.course.speed * factor - this.speed) * (1 - Math.exp(-5.8 * dt))
    this.distance = Math.min(this.course.length, this.distance + this.speed * dt)
    if (this.flying) {
      const duration = this.trick ? RAMP_TIME : JUMP_TIME
      const h = this.trick ? RAMP_HEIGHT : JUMP_HEIGHT
      const t = (this.distance - this.jumpStart) / (this.course.speed * duration)
      this.jumpProgress = clamp(t, 0, 1)
      this.height = h * arc(t) + this.jumpOffset * (1 - this.jumpProgress)
      if (t >= 1) {
        this.lastLanding = this.age
        this.flying = false
        this.trick = false
        this.jumpProgress = 0
        this.cue('land')
        if (this.readyJump) this.launch(false)
      }
    }
    this.collide()
    if (this.distance >= this.course.length && this.outcome === 'racing') {
      if (this.course.race.mode === 'endless') {
        this.nextWave()
        return
      }
      if (this.bossHealth) {
        this.bossEscaped = true
        this.outcome = 'fail'
        this.cue('fail')
        return
      }
      this.outcome = 'clear'
      this.bonuses += 100 * this.stars
      this.cue('clear')
    }
  }
  advance(seconds: number) {
    if (seconds <= 0 || this.outcome !== 'racing') return
    this.stepCarry += seconds
    while (this.stepCarry + 1e-9 >= STEP && this.outcome === 'racing') {
      this.step(STEP)
      this.stepCarry -= STEP
    }
  }
}
