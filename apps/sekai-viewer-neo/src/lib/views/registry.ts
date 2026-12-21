import type { Component } from "svelte";
import type { LayerId } from "#lib/layers/layers.js";
import CardView from "./card/CardView.svelte";
import EventView from "./event/EventView.svelte";
import GachaPoolView from "./gacha/GachaPoolView.svelte";
import GachaView from "./gacha/GachaView.svelte";
import VirtualLiveView from "./live/VirtualLiveView.svelte";
import ModelView from "./model/ModelView.svelte";
import PlayerView from "./player/PlayerView.svelte";
import ReaderView from "./reader/ReaderView.svelte";
import SongView from "./song/SongView.svelte";
import CostumeView from "./costume/CostumeView.svelte";
import FixtureView from "./mysekai/FixtureView.svelte";
import MaterialView from "./mysekai/MaterialView.svelte";
import UnitView from "./unit/UnitView.svelte";

/** A content view takes the data of its page's load. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each view types its own data
type ContentView = Component<{ data: any }>;

/** The view of each content layer, shared with its full page (src/routes/<kind>/…). */
export const viewComponents: Partial<Record<LayerId, ContentView>> = {
  card: CardView,
  event: EventView,
  song: SongView,
  gacha: GachaView,
  gachaPool: GachaPoolView,
  virtualLive: VirtualLiveView,
  mysekaiMaterial: MaterialView,
  mysekaiFixture: FixtureView,
  costume: CostumeView,
  unit: UnitView,
  reader: ReaderView,
  model: ModelView,
  // The player takes no props: it reads the visitor's queue, and ignores the page data passed in.
  player: PlayerView as unknown as ContentView
};
