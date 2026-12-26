// lottie-web ships types only for its main entry. The "light" build is the one
// we use: it has no expression engine, so it needs no eval (forbidden in MV3).
declare module "lottie-web/build/player/lottie_light" {
  import type { LottiePlayer } from "lottie-web";
  const lottie: LottiePlayer;
  export default lottie;
}
