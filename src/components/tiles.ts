import {
  Activity,
  Archive,
  Brain,
  Code2,
  Cpu,
  FileText,
  Key,
  Layers,
  LayoutDashboard,
  Settings,
  Terminal,
  Users,
  type LucideIcon,
} from "lucide-react";

export type TileId =
  | "dashboard"
  | "playground"
  | "providers"
  | "models"
  | "combos"
  | "knowledge"
  | "memory"
  | "api"
  | "users"
  | "metrics"
  | "settings"
  | "backup";
export type TileDef = {
  id: TileId;
  icon: LucideIcon;
  color: string;
  wide: boolean;
  en: [string, string];
  pt: [string, string];
};

export const TILES: TileDef[] = [
  {
    id: "dashboard",
    icon: LayoutDashboard,
    color: "bg-tile-blue",
    wide: true,
    en: ["Dashboard", "Requests, tokens & savings at a glance"],
    pt: ["Dashboard", "Requisições, tokens e economia"],
  },
  {
    id: "playground",
    icon: Terminal,
    color: "bg-tile-orange",
    wide: true,
    en: ["Playground", "Test AI in real time"],
    pt: ["Playground", "Teste IA em tempo real"],
  },
  {
    id: "providers",
    icon: Key,
    color: "bg-tile-indigo",
    wide: false,
    en: ["Providers & Endpoints", "Keys and connections"],
    pt: ["Provedores & Endpoints", "Chaves e conexões"],
  },
  {
    id: "models",
    icon: Cpu,
    color: "bg-tile-violet",
    wide: false,
    en: ["Model Catalog", "Prefixed model IDs"],
    pt: ["Catálogo de Modelos", "IDs com prefixo"],
  },
  {
    id: "combos",
    icon: Layers,
    color: "bg-tile-magenta",
    wide: true,
    en: ["Combos & Routing", "Priorities, fallback & interceptors"],
    pt: ["Combos & Roteamento", "Prioridades, fallback e interceptores"],
  },
  {
    id: "knowledge",
    icon: FileText,
    color: "bg-tile-emerald",
    wide: false,
    en: ["Knowledge (MD)", "Persistent context"],
    pt: ["Conhecimento (MD)", "Contexto persistente"],
  },
  {
    id: "memory",
    icon: Brain,
    color: "bg-tile-deepindigo",
    wide: false,
    en: ["User Memory", "Sliding window"],
    pt: ["Memória do Usuário", "Janela deslizante"],
  },
  {
    id: "api",
    icon: Code2,
    color: "bg-tile-cyan",
    wide: false,
    en: ["API & Integration", "sk-gw keys"],
    pt: ["API & Integração", "Chaves sk-gw"],
  },
  {
    id: "users",
    icon: Users,
    color: "bg-tile-amber",
    wide: false,
    en: ["Users & Keys", "Operators & roles"],
    pt: ["Usuários & Chaves", "Operadores e papéis"],
  },
  {
    id: "metrics",
    icon: Activity,
    color: "bg-tile-red",
    wide: false,
    en: ["Metrics", "Failures, failover & audit"],
    pt: ["Métricas", "Falhas, failover e auditoria"],
  },
  {
    id: "settings",
    icon: Settings,
    color: "bg-tile-slate",
    wide: false,
    en: ["Settings", "Memory & capability bridges"],
    pt: ["Configurações", "Memória e pontes de capacidade"],
  },
  {
    id: "backup",
    icon: Archive,
    color: "bg-tile-teal",
    wide: false,
    en: ["Backup & Restore", "Export / import JSON"],
    pt: ["Backup & Restauração", "Exportar / importar JSON"],
  },
];
