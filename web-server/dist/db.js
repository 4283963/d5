"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.tasks = exports.experiments = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const dataDir = path_1.default.join(__dirname, '..', 'data');
const dbPath = path_1.default.join(dataDir, 'database.json');
let db = { experiments: [], tasks: [] };
function load() {
    if (!fs_1.default.existsSync(dataDir)) {
        fs_1.default.mkdirSync(dataDir, { recursive: true });
    }
    if (fs_1.default.existsSync(dbPath)) {
        try {
            db = JSON.parse(fs_1.default.readFileSync(dbPath, 'utf-8'));
        }
        catch {
            db = { experiments: [], tasks: [] };
        }
    }
    else {
        save();
    }
}
function save() {
    fs_1.default.writeFileSync(dbPath, JSON.stringify(db, null, 2));
}
load();
exports.experiments = {
    getAll() {
        return [...db.experiments].sort((a, b) => b.created_at - a.created_at);
    },
    getById(id) {
        return db.experiments.find(e => e.id === id);
    },
    create(exp) {
        db.experiments.push(exp);
        save();
        return exp;
    },
    delete(id) {
        const idx = db.experiments.findIndex(e => e.id === id);
        if (idx === -1)
            return false;
        db.experiments.splice(idx, 1);
        db.tasks = db.tasks.filter(t => t.experiment_id !== id);
        save();
        return true;
    }
};
exports.tasks = {
    getByExperimentId(experimentId) {
        return db.tasks
            .filter(t => t.experiment_id === experimentId)
            .sort((a, b) => b.created_at - a.created_at);
    },
    getById(id) {
        return db.tasks.find(t => t.id === id);
    },
    create(task) {
        db.tasks.push(task);
        save();
        return task;
    },
    update(id, updates) {
        const task = db.tasks.find(t => t.id === id);
        if (!task)
            return false;
        Object.assign(task, updates);
        save();
        return true;
    },
    getHDF5PathsByExperimentId(experimentId) {
        return db.tasks
            .filter(t => t.experiment_id === experimentId && t.hdf5_path)
            .map(t => t.hdf5_path);
    }
};
