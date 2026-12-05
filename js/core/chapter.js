/* chapter.js — base class. A chapter owns a full-bleed element, one or more
   canvas layers, and an async enter script. Subclasses implement build()
   (DOM + layers) and enter(tl, sm) (the choreography). */
import { el, preloadImages } from './utils.js';

export class Chapter {
  constructor({ id, title, cn, engine, audio }) {
    this.id = id;
    this.title = title;
    this.cn = cn;
    this.engine = engine;
    this.audio = audio;
    this.el = el('section', 'chapter');
    this.el.id = 'chapter-' + id;
    this.el.setAttribute('data-chapter', id);
    this.layers = {};
    this.timeline = null;
    this.images = {};
    this._engineTasks = [];
  }

  /** create a named canvas layer inside this chapter */
  layer(name, opts = {}) {
    const l = this.engine.createLayer(this.el, opts);
    this.layers[name] = l;
    return l;
  }

  /** register an engine task that auto-stops on leave */
  frame(fn) {
    const off = this.engine.add(fn);
    this._engineTasks.push(off);
    return off;
  }

  async preload(map) {
    this.images = await preloadImages(map);
    return this.images;
  }

  /** subclasses override */
  build() { }

  /** subclasses override: returns the choreography promise */
  async enter(tl, sm) { }

  /** called before the chapter is hidden; cancel-safe cleanup */
  async leave(ms) {
    this._engineTasks.forEach(off => off());
    this._engineTasks = [];
  }
}
