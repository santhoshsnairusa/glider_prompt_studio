import type {
  DatabaseConfig,
  StackCatalog,
  StackCatalogCategory,
  StackCatalogCategoryMeta,
} from './types.js';

export interface StackPreset {
  id: string;
  name: string;
  tagline: string;
  frontend: string;
  frontendLanguage: string;
  styling: string;
  stateManagement: string;
  backend: string;
  backendLanguage: string;
  apiStyle: string;
  architecturePattern: string;
  databases: Omit<DatabaseConfig, 'id'>[];
  authentication: string;
  testingStrategy: string;
  deploymentTarget: string;
}

export const STACK_PRESETS: readonly StackPreset[] = [
  {
    id: 'mern-ts',
    name: 'React + Express + MongoDB (TypeScript)',
    tagline: 'Full-stack TypeScript monorepo with Vite React UI, Express REST API, and MongoDB.',
    frontend: 'React 19 (Vite)',
    frontendLanguage: 'TypeScript',
    styling: 'Tailwind CSS',
    stateManagement: 'React Context + Hooks',
    backend: 'Node.js + Express',
    backendLanguage: 'TypeScript',
    apiStyle: 'REST (JSON)',
    architecturePattern: 'Modular Monolith',
    databases: [
      { engine: 'MongoDB', role: 'primary', ormOrDriver: 'Mongoose', notes: 'Document store for workflow & workspace state' },
    ],
    authentication: 'JWT + OAuth 2.0',
    testingStrategy: 'Vitest + Supertest',
    deploymentTarget: 'Docker / Cloud Run',
  },
  {
    id: 'nextjs-postgres',
    name: 'Next.js + PostgreSQL + Prisma',
    tagline: 'App Router full-stack web app with relational data modeling and server actions.',
    frontend: 'Next.js (App Router)',
    frontendLanguage: 'TypeScript',
    styling: 'Tailwind CSS',
    stateManagement: 'TanStack Query + Zustand',
    backend: 'Next.js Route Handlers',
    backendLanguage: 'TypeScript',
    apiStyle: 'REST + Server Actions',
    architecturePattern: 'Clean Architecture',
    databases: [
      { engine: 'PostgreSQL', role: 'primary', ormOrDriver: 'Prisma', notes: 'Relational primary store' },
      { engine: 'Redis', role: 'cache', ormOrDriver: 'ioredis', notes: 'Session & query cache' },
    ],
    authentication: 'NextAuth / OAuth 2.0',
    testingStrategy: 'Vitest + Playwright',
    deploymentTarget: 'Vercel / Railway',
  },
  {
    id: 'fastapi-react',
    name: 'React + FastAPI + PostgreSQL',
    tagline: 'High-performance Python API paired with a modern React TypeScript SPA.',
    frontend: 'React (Vite)',
    frontendLanguage: 'TypeScript',
    styling: 'Tailwind CSS',
    stateManagement: 'TanStack Query',
    backend: 'Python FastAPI',
    backendLanguage: 'Python 3.12',
    apiStyle: 'REST (OpenAPI 3.1)',
    architecturePattern: 'Layered Service Architecture',
    databases: [
      { engine: 'PostgreSQL', role: 'primary', ormOrDriver: 'SQLAlchemy 2.0', notes: 'Primary OLTP database' },
      { engine: 'pgvector', role: 'vector', ormOrDriver: 'pgvector-python', notes: 'Embeddings & semantic search' },
    ],
    authentication: 'OAuth 2.0 / JWT',
    testingStrategy: 'Pytest + Vitest',
    deploymentTarget: 'Docker / Kubernetes',
  },
  {
    id: 'event-microservices',
    name: 'Event-Driven Microservices (Node + Go)',
    tagline: 'Independently deployable services with MongoDB, Redis, and async messaging.',
    frontend: 'React + Micro-frontends',
    frontendLanguage: 'TypeScript',
    styling: 'Tailwind CSS',
    stateManagement: 'Redux Toolkit',
    backend: 'Node.js / Go Services',
    backendLanguage: 'TypeScript + Go',
    apiStyle: 'REST + gRPC + Async Events',
    architecturePattern: 'Microservices (Event-Driven)',
    databases: [
      { engine: 'MongoDB', role: 'primary', ormOrDriver: 'Native Driver', notes: 'Service-owned document collections' },
      { engine: 'Redis', role: 'cache', ormOrDriver: 'Redis Streams', notes: 'Caching & event transport' },
    ],
    authentication: 'OIDC / API Gateway JWT',
    testingStrategy: 'Contract Tests + Integration Suite',
    deploymentTarget: 'Kubernetes (GKE / EKS)',
  },
  {
    id: 'mobile-expo',
    name: 'React Native (Expo) + Node API',
    tagline: 'Cross-platform iOS & Android app backed by a TypeScript API and MongoDB.',
    frontend: 'React Native (Expo)',
    frontendLanguage: 'TypeScript',
    styling: 'NativeWind',
    stateManagement: 'Zustand',
    backend: 'Node.js + Fastify',
    backendLanguage: 'TypeScript',
    apiStyle: 'REST (JSON)',
    architecturePattern: 'Clean Architecture',
    databases: [
      { engine: 'MongoDB', role: 'primary', ormOrDriver: 'Mongoose', notes: 'User & synced app data' },
    ],
    authentication: 'Firebase Auth / JWT',
    testingStrategy: 'Jest + Detox',
    deploymentTarget: 'EAS + Fly.io',
  },
];

export const ARCHITECTURE_PATTERNS = [
  'Monolith',
  'Modular Monolith',
  'Clean Architecture',
  'Hexagonal (Ports & Adapters)',
  'Layered Service Architecture',
  'Microservices (Event-Driven)',
  'Serverless / Edge Functions',
  'Jamstack / Static + API',
  'CQRS + Event Sourcing',
] as const;

export const DATABASE_ENGINES = [
  'MongoDB',
  'PostgreSQL',
  'MySQL',
  'SQLite',
  'Redis',
  'Elasticsearch / OpenSearch',
  'DynamoDB',
  'Firestore',
  'Supabase (Postgres)',
  'Microsoft SQL Server',
  'Oracle DB',
  'Cassandra',
  'pgvector / Qdrant',
  'Kafka / RabbitMQ',
] as const;

export const API_STYLES = [
  'REST (JSON)',
  'GraphQL',
  'tRPC',
  'gRPC',
  'REST + WebSockets',
  'REST + Server Actions',
  'REST (OpenAPI 3.1)',
  'REST + gRPC + Async Events',
  'Event-Driven / Async',
  'None (Client-only / CLI)',
] as const;

export const FRONTEND_OPTIONS = [
  'React 19 (Vite)',
  'React (Vite)',
  'Next.js (App Router)',
  'Vue 3 (Vite)',
  'Angular',
  'SvelteKit',
  'React Native (Expo)',
  'React + Micro-frontends',
  'Flutter',
  'SolidJS',
  'Astro',
  'None (Backend / CLI only)',
] as const;

export const BACKEND_OPTIONS = [
  'Node.js + Express',
  'Node.js + Fastify',
  'NestJS',
  'Next.js Route Handlers',
  'Python FastAPI',
  'Python Django',
  'Go (Gin / Fiber)',
  'Node.js / Go Services',
  'Java Spring Boot',
  '.NET 9 Web API',
  'Ruby on Rails',
  'Rust (Axum / Actix)',
  'None (Frontend only)',
] as const;

export const STACK_CATALOG_CATEGORIES: readonly StackCatalogCategoryMeta[] = [
  { key: 'frontendFrameworks', label: 'Frontend Frameworks', group: 'Frontend', placeholder: 'e.g., Remix, Qwik, Blazor...' },
  { key: 'frontendLanguages', label: 'Frontend Languages', group: 'Frontend', placeholder: 'e.g., TypeScript, Elm, Dart...' },
  { key: 'stylingOptions', label: 'Styling & UI Libraries', group: 'Frontend', placeholder: 'e.g., Tailwind CSS, Shadcn UI, Mantine...' },
  { key: 'stateManagementOptions', label: 'State Management', group: 'Frontend', placeholder: 'e.g., Zustand, Redux Toolkit, Signals...' },
  { key: 'backendFrameworks', label: 'Backend Frameworks', group: 'Backend & API', placeholder: 'e.g., Hono, Quarkus, Elixir Phoenix...' },
  { key: 'backendLanguages', label: 'Backend Languages', group: 'Backend & API', placeholder: 'e.g., TypeScript, Python 3.12, Rust...' },
  { key: 'apiStyles', label: 'API Styles', group: 'Backend & API', placeholder: 'e.g., REST (JSON), GraphQL, OData...' },
  { key: 'architecturePatterns', label: 'Architecture Patterns', group: 'Architecture & Data', placeholder: 'e.g., Domain-Driven Design, Pipe & Filter...' },
  { key: 'databaseEngines', label: 'Database Engines', group: 'Architecture & Data', placeholder: 'e.g., CockroachDB, Neo4j, ClickHouse...' },
  { key: 'ormOrDrivers', label: 'ORMs & DB Drivers', group: 'Architecture & Data', placeholder: 'e.g., Mongoose, Prisma, Drizzle ORM...' },
  { key: 'authenticationOptions', label: 'Authentication & Identity', group: 'Quality & Ops', placeholder: 'e.g., Clerk, Okta OIDC, Passkeys...' },
  { key: 'testingStrategies', label: 'Testing Strategies', group: 'Quality & Ops', placeholder: 'e.g., Vitest + Playwright, k6 Load Tests...' },
  { key: 'deploymentTargets', label: 'Deployment Targets', group: 'Quality & Ops', placeholder: 'e.g., AWS ECS, Azure Container Apps...' },
] as const;

export const DEFAULT_STACK_CATALOG: StackCatalog = {
  frontendFrameworks: [...FRONTEND_OPTIONS],
  frontendLanguages: ['TypeScript', 'JavaScript', 'Dart', 'Kotlin', 'Swift', 'HTML / CSS', 'None'],
  stylingOptions: [
    'Tailwind CSS',
    'Shadcn UI',
    'Material UI (MUI)',
    'CSS Modules',
    'Bootstrap',
    'Chakra UI',
    'Ant Design',
    'NativeWind',
    'Sass / SCSS',
    'Styled Components',
  ],
  stateManagementOptions: [
    'React Context + Hooks',
    'TanStack Query + Zustand',
    'TanStack Query',
    'Zustand',
    'Redux Toolkit',
    'Jotai',
    'Pinia',
    'NgRx',
    'MobX',
    'None',
  ],
  backendFrameworks: [...BACKEND_OPTIONS],
  backendLanguages: ['TypeScript', 'JavaScript (Node.js)', 'Python 3.12', 'Go', 'TypeScript + Go', 'Java 21', 'C# (.NET)', 'Rust', 'Ruby', 'PHP', 'None'],
  apiStyles: [...API_STYLES],
  architecturePatterns: [...ARCHITECTURE_PATTERNS],
  databaseEngines: [...DATABASE_ENGINES],
  ormOrDrivers: [
    'Mongoose',
    'Native Driver',
    'Prisma',
    'Drizzle ORM',
    'TypeORM',
    'Sequelize',
    'SQLAlchemy 2.0',
    'Entity Framework Core',
    'Spring Data JPA',
    'ioredis',
    'Redis Streams',
    'pgvector-python',
  ],
  authenticationOptions: [
    'JWT + OAuth 2.0',
    'NextAuth / OAuth 2.0',
    'OAuth 2.0 / JWT',
    'OIDC / API Gateway JWT',
    'Firebase Auth / JWT',
    'Auth0',
    'Keycloak',
    'Microsoft Entra ID',
    'Session Cookies',
    'API Keys',
    'None',
  ],
  testingStrategies: [
    'Vitest + Supertest',
    'Vitest + Playwright',
    'Pytest + Vitest',
    'Jest + Testing Library',
    'Jest + Detox',
    'Contract Tests + Integration Suite',
    'Cypress + Jest',
    'JUnit + Mockito',
    'xUnit + Integration Tests',
  ],
  deploymentTargets: [
    'Docker / Cloud Run',
    'Vercel / Railway',
    'Docker / Kubernetes',
    'Kubernetes (GKE / EKS)',
    'EAS + Fly.io',
    'AWS ECS / Lambda',
    'Azure App Service',
    'Render / Fly.io',
    'On-Premise Linux / Windows Server',
  ],
};

export function createEmptyCustomCatalog(): StackCatalog {
  return {
    frontendFrameworks: [],
    frontendLanguages: [],
    stylingOptions: [],
    stateManagementOptions: [],
    backendFrameworks: [],
    backendLanguages: [],
    apiStyles: [],
    architecturePatterns: [],
    databaseEngines: [],
    ormOrDrivers: [],
    authenticationOptions: [],
    testingStrategies: [],
    deploymentTargets: [],
  };
}

export function mergeStackCatalog(customItems?: Partial<StackCatalog>): StackCatalog {
  const merged = createEmptyCustomCatalog();
  for (const meta of STACK_CATALOG_CATEGORIES) {
    const key = meta.key;
    const base = DEFAULT_STACK_CATALOG[key];
    const extras = Array.isArray(customItems?.[key]) ? customItems[key]! : [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of [...base, ...extras]) {
      const val = String(raw || '').trim();
      if (!val) continue;
      const lower = val.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      list.push(val);
    }
    merged[key] = list;
  }
  return merged;
}

export function isValidStackCatalogCategory(value: string): value is StackCatalogCategory {
  return STACK_CATALOG_CATEGORIES.some((c) => c.key === value);
}
