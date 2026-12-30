import type { ComponentType } from "react";
import type { TileId } from "../tiles";
import { ApiBoxer, SettingsBoxer, UsersBoxer } from "./admin";
import { CombosBoxer, ModelsBoxer, ProvidersBoxer } from "./catalog";
import { KnowledgeBoxer, MemoryBoxer } from "./content";
import { BackupBoxer, DashboardBoxer, MetricsBoxer } from "./overview";
import { PlaygroundBoxer } from "./playground";

export const BOXERS: Record<TileId, ComponentType> = {
  dashboard: DashboardBoxer,
  playground: PlaygroundBoxer,
  providers: ProvidersBoxer,
  models: ModelsBoxer,
  combos: CombosBoxer,
  knowledge: KnowledgeBoxer,
  memory: MemoryBoxer,
  api: ApiBoxer,
  users: UsersBoxer,
  metrics: MetricsBoxer,
  settings: SettingsBoxer,
  backup: BackupBoxer,
};
