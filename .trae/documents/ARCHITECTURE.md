## 1. 架构设计

三端分离架构：Python 物理求解器、Node.js Web 服务层、React 前端可视化层，通过 REST API 和消息队列解耦。

```mermaid
graph LR
    subgraph "web-ui 前端"
        A["React + TypeScript"] --> B["Canvas2D/WebGL 渲染"]
        A --> C["Zustand 状态管理"]
        A --> D["参数配置表单"]
    end
    
    subgraph "web-server 服务层"
        E["Egg.js + TypeScript"] --> F["REST API 控制器"]
        E --> G["任务队列 Bull"]
        E --> H["HDF5 文件管理"]
        E --> I["SQLite 元数据存储"]
    end
    
    subgraph "solver-engine 求解器"
        J["Python + NumPy/SciPy"] --> K["Navier-Stokes 求解器 (FDM)"]
        J --> L["Poisson 方程求解器 (FEM)"]
        J --> M["细胞轨迹积分器"]
        J --> N["HDF5 输出模块"]
    end
    
    D --> F
    F --> G
    G --> J
    N --> H
    H --> B
```

## 2. 技术栈描述

### 前端 web-ui

* **框架**：React 18 + TypeScript 5

* **构建工具**：Vite 5

* **样式**：Tailwind CSS 3

* **状态管理**：Zustand

* **可视化**：Canvas2D (原生 API)

* **路由**：React Router DOM 6

* **图标**：Lucide React

* **数据请求**：Axios

### 后端 web-server

* **框架**：Egg.js 3 + TypeScript

* **任务队列**：Bull (Redis)

* **数据存储**：SQLite 3 (实验元数据) + HDF5 (轨迹数据)

* **进程管理**：child\_process 调用 Python

### 求解器 solver-engine

* **语言**：Python 3.10+

* **核心库**：NumPy 1.24, SciPy 1.10

* **CFD 方法**：有限差分法 (FDM) 求解 Navier-Stokes

* **电场求解**：有限元法 (FEM) / 有限差分法 求解 Poisson 方程

* **数据输出**：h5py (HDF5)

* **粒子追踪**：四阶 Runge-Kutta 积分

## 3. 目录结构

```
D5/
├── solver-engine/
│   ├── src/
│   │   ├── __init__.py
│   │   ├── navier_stokes.py      # NS 方程求解器
│   │   ├── poisson.py            # 泊松方程求解器
│   │   ├── cell_tracker.py       # 细胞轨迹追踪
│   │   ├── geometry.py           # 几何建模
│   │   └── io_utils.py           # HDF5 输出
│   ├── main.py                   # 入口脚本
│   └── requirements.txt
├── web-server/
│   ├── app/
│   │   ├── controller/           # API 控制器
│   │   ├── service/              # 业务逻辑
│   │   ├── model/                # 数据模型
│   │   ├── queue/                # 任务队列
│   │   └── middleware/
│   ├── config/
│   ├── data/                     # HDF5 文件存储
│   └── package.json
└── web-ui/
    ├── src/
    │   ├── components/           # React 组件
    │   │   ├── Canvas/
    │   │   ├── ControlPanel/
    │   │   ├── ParamForm/
    │   │   └── TaskList/
    │   ├── hooks/                # 自定义 Hooks
    │   ├── pages/                # 页面
    │   ├── store/                # Zustand Store
    │   ├── utils/                # 工具函数
    │   └── types/                # TypeScript 类型
    └── package.json
```

## 4. API 定义

### 仿真实验 API

```typescript
// 实验配置类型
interface SimulationConfig {
  id: string;
  name: string;
  geometry: {
    type: 'rect' | 'cross' | 'serpentine';
    width: number;
    height: number;
    channelWidth: number;
  };
  fluid: {
    viscosity: number;      // Pa·s
    density: number;        // kg/m³
    inletVelocity: number;  // m/s
  };
  electric: {
    enabled: boolean;
    voltage: number;        // V
    electrodePositions: number[][];
  };
  cells: {
    count: number;
    diameter: number;       // μm
    density: number;        // kg/m³
    permittivity: number;
  };
  simulation: {
    totalTime: number;      // s
    timeStep: number;       // s
    gridResolution: number; // 网格点数
  };
}

// 任务状态类型
interface SimulationTask {
  id: string;
  configId: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;         // 0-100
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  error?: string;
}

// API 端点
GET    /api/experiments              // 获取实验列表
POST   /api/experiments              // 创建新实验
GET    /api/experiments/:id          // 获取实验详情
DELETE /api/experiments/:id          // 删除实验
GET    /api/experiments/:id/tasks    // 获取实验的任务列表
POST   /api/experiments/:id/run      // 提交仿真任务
GET    /api/tasks/:id                // 获取任务状态
GET    /api/tasks/:id/results        // 获取结果数据 (HDF5 元数据)
GET    /api/tasks/:id/download       // 下载 HDF5 文件
```

## 5. 数据模型

```mermaid
erDiagram
    EXPERIMENT ||--o{ TASK : has
    EXPERIMENT {
        string id PK
        string name
        string config_json
        datetime created_at
    }
    TASK {
        string id PK
        string experiment_id FK
        string status
        float progress
        string hdf5_path
        datetime created_at
        datetime started_at
        datetime completed_at
        string error_message
    }
```

## 6. 核心算法

### 6.1 Navier-Stokes 求解器 (MAC 网格投影法)

1. 求解中间速度场（显式时间步进）
2. 求解压力泊松方程 (SOR / Jacobi 迭代)
3. 速度投影校正，满足连续性方程

### 6.2 细胞运动模型

* 流体拖拽力: `F_drag = 6πηr(v_fluid - v_cell)`

* 介电泳力 (DEP): `F_dep = 2πεr³ Re[f_CM] ∇|E|²`

* 运动方程: `m dv_cell/dt = F_drag + F_dep + F_gravity`

* 时间积分: 四阶 Runge-Kutta

### 6.3 HDF5 数据格式

```
/
├── grid/
│   ├── x            (Nx, Ny)  float64
│   ├── y            (Nx, Ny)  float64
├── flow/
│   ├── velocity_x   (Nt, Nx, Ny) float32
│   ├── velocity_y   (Nt, Nx, Ny) float32
│   ├── pressure     (Nt, Nx, Ny) float32
├── electric/
│   ├── potential    (Nt, Nx, Ny) float32
│   ├── e_field_x    (Nt, Nx, Ny) float32
│   ├── e_field_y    (Nt, Nx, Ny) float32
└── cells/
    ├── position_x   (Nt, Ncells) float32
    ├── position_y   (Nt, Ncells) float32
    ├── velocity_x   (Nt, Ncells) float32
    ├── velocity_y   (Nt, Ncells) float32
```

