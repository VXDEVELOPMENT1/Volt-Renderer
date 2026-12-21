import { GetConfiguration } from '@volt/configuration';
import { VoltLogger } from '@volt/utils';
import { Rectangle, Texture, TextureSource } from 'pixi.js';

export interface ICompanionFrame
{
    x: number;
    y: number;
    w: number;
    h: number;
    ox: number;
    oy: number;
}

export interface ICompanionSheet
{
    image: HTMLImageElement;
    frames: Map<string, ICompanionFrame>;
}

export interface ICompanionAtlas extends ICompanionSheet
{
    textures: Map<string, Texture>;
    source: TextureSource;
}

export interface ICompanionShowcase
{
    body: ICompanionSheet;
    effects: ICompanionSheet;
    direction: number;
}

interface ICompanionShowcaseConfig
{
    body: string;
    effects: string;
    direction: number;
}

export interface ICompanionFlight
{
    duration?: number;
    climb?: number;
    height?: number;
    spins?: number;
    radius?: number;
}

export interface ICompanionAnimation
{
    frames?: number;
    fps?: number;
    amplitude?: number;
    period?: number;
    min?: number;
    max?: number;
    duration?: number;
    drop?: number;
    rise?: number;
    freeze?: number;
    steps?: number;
    flight?: ICompanionFlight;
    emitters?: number[][][][];
}

export interface ICompanionAction
{
    name: string;
    duration?: number;
    fade?: number;
    wait?: number;
    creep?: number;
    hold?: number;
    crack?: number;
    ignite?: number;
    sink?: number;
}

export interface ICompanionActions
{
    delay?: number[];
    list: ICompanionAction[];
}

export interface ICompanionQualityValue
{
    high: number;
    medium: number;
    low: number;
}

export interface ICompanionParticleConfig
{
    count?: ICompanionQualityValue;
    rate?: ICompanionQualityValue;
    radiusX?: number;
    radiusY?: number;
    height?: number;
    period?: number;
    life?: number;
    spread?: number;
    rise?: number;
    max?: number;
    speed?: number;
    sequence?: number;
    blend?: string;
    emit?: { [animation: string]: number[] };
    textures: string[];
}

export interface ICompanionHoverConfig
{
    height: number;
    followDistance: number;
    lateralOffset: number;
}

export class CompanionAssetSet
{
    public static STATE_LOADING: number = 0;
    public static STATE_READY: number = 1;
    public static STATE_FAILED: number = 2;

    private _key: string;
    private _state: number;
    private _baseUrl: string;
    private _suffix: string;
    private _bodies: Map<number, ICompanionAtlas>;
    private _effects: Map<number, ICompanionAtlas>;
    private _animations: { [key: string]: ICompanionAnimation };
    private _particles: { [key: string]: ICompanionParticleConfig };
    private _hover: ICompanionHoverConfig;
    private _actions: ICompanionActions;
    private _iconUrl: string;
    private _previewUrl: string;
    private _references: number;
    private _showcaseConfig: ICompanionShowcaseConfig;
    private _showcase: Promise<ICompanionShowcase>;

    constructor(key: string, baseUrl: string, suffix: string = '')
    {
        this._key = key;
        this._state = CompanionAssetSet.STATE_LOADING;
        this._baseUrl = baseUrl;
        this._suffix = (suffix || '');
        this._bodies = new Map();
        this._effects = new Map();
        this._animations = {};
        this._particles = {};
        this._hover = { height: 1.5, followDistance: 0.9, lateralOffset: 0.7 };
        this._actions = null;
        this._iconUrl = this.url('icon.png');
        this._previewUrl = this.url('preview.png');
        this._references = 0;
        this._showcaseConfig = null;
        this._showcase = null;
    }

    public async load(): Promise<void>
    {
        try
        {
            const manifest = await this.fetchJson('manifest.json');
            const atlases = (manifest.atlases || {}) as { [scale: string]: { body: string, effects: string } };
            const [ animations, particles ] = await Promise.all([ this.fetchJson(manifest.animations || 'animations.json'), this.fetchJson(manifest.particles || 'particles.json') ]);

            this._animations = animations as { [key: string]: ICompanionAnimation };
            this._particles = particles as { [key: string]: ICompanionParticleConfig };
            this._actions = this.parseActions(animations && animations.actions);

            if(manifest.hover)
            {
                this._hover = {
                    height: this.number(manifest.hover.height, this._hover.height),
                    followDistance: this.number(manifest.hover.followDistance, this._hover.followDistance),
                    lateralOffset: this.number(manifest.hover.lateralOffset, this._hover.lateralOffset)
                };
            }

            if(manifest.icon) this._iconUrl = this.url(manifest.icon);
            if(manifest.preview) this._previewUrl = this.url(manifest.preview);

            if(manifest.showcase && manifest.showcase.body && manifest.showcase.effects)
            {
                this._showcaseConfig = {
                    body: String(manifest.showcase.body),
                    effects: String(manifest.showcase.effects),
                    direction: this.number(manifest.showcase.direction, 4)
                };
            }

            const jobs: Promise<void>[] = [];

            for(const scaleKey of Object.keys(atlases))
            {
                const scale = parseInt(scaleKey);
                const entry = atlases[scaleKey];

                if(isNaN(scale) || !entry) continue;

                jobs.push(this.loadAtlas(entry.body).then(atlas =>
                {
                    this._bodies.set(scale, atlas);
                }));
                jobs.push(this.loadAtlas(entry.effects).then(atlas =>
                {
                    this._effects.set(scale, atlas);
                }));
            }

            await Promise.all(jobs);

            this._state = (this._bodies.size ? CompanionAssetSet.STATE_READY : CompanionAssetSet.STATE_FAILED);
        }

        catch (error)
        {
            VoltLogger.error('Companion assets failed to load', this._key, error);

            this._state = CompanionAssetSet.STATE_FAILED;
        }
    }

    private parseActions(value: any): ICompanionActions
    {
        if(!value || !Array.isArray(value.list)) return null;

        const list = (value.list as ICompanionAction[]).filter(action => action && ((action.name === 'dark') || (action.name === 'petrify')));

        if(!list.length) return null;

        const delay = Array.isArray(value.delay) ? value.delay.map((entry: unknown) => this.number(entry, 9000)) : [ 7000, 13000 ];

        return { delay: [ Math.max(1000, delay[0]), Math.max(1000, delay[1] ?? delay[0]) ], list };
    }

    private number(value: unknown, fallback: number): number
    {
        const parsed = Number(value);

        return isFinite(parsed) ? parsed : fallback;
    }

    private url(name: string): string
    {
        return (this._baseUrl + name + this._suffix);
    }

    private async fetchJson(name: string): Promise<any>
    {
        const response = await fetch(this.url(name));

        if(!response.ok) throw new Error('HTTP ' + response.status + ' ' + name);

        return response.json();
    }

    private async loadSheet(name: string): Promise<ICompanionSheet>
    {
        const data = await this.fetchJson(name);
        const image = await this.loadImage(this.url(data.image));
        const frames = new Map<string, ICompanionFrame>();

        for(const frameName of Object.keys(data.frames || {}))
        {
            const frame = data.frames[frameName] as ICompanionFrame;

            if(!frame || (frame.w <= 0) || (frame.h <= 0)) continue;

            frames.set(frameName, frame);
        }

        return { image, frames };
    }

    private async loadAtlas(name: string): Promise<ICompanionAtlas>
    {
        const sheet = await this.loadSheet(name);
        const source = Texture.from(sheet.image, true).source;
        const textures = new Map<string, Texture>();

        source.scaleMode = 'nearest';

        for(const [ frameName, frame ] of sheet.frames.entries())
        {
            textures.set(frameName, new Texture({ source, frame: new Rectangle(frame.x, frame.y, frame.w, frame.h) }));
        }

        return { image: sheet.image, frames: sheet.frames, textures, source };
    }

    public getShowcase(): Promise<ICompanionShowcase>
    {
        if(this._showcase !== null) return this._showcase;

        const config = this._showcaseConfig;

        if(!config) return Promise.resolve(null);

        const request = Promise.all([ this.loadSheet(config.body), this.loadSheet(config.effects) ])
            .then(([ body, effects ]) => ({ body, effects, direction: config.direction }))
            .catch(error =>
            {
                VoltLogger.error('Companion showcase failed to load', this._key, error);

                if(this._showcase === request) this._showcase = null;

                return null;
            });

        this._showcase = request;

        return request;
    }

    private loadImage(url: string): Promise<HTMLImageElement>
    {
        return new Promise((resolve, reject) =>
        {
            const image = new Image();

            image.crossOrigin = 'anonymous';
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('Image failed ' + url));
            image.src = url;
        });
    }

    public resolveScale(scale: number): number
    {
        if(this._bodies.has(scale)) return scale;

        let best = -1;

        for(const available of this._bodies.keys())
        {
            if((best === -1) || (Math.abs(available - scale) < Math.abs(best - scale))) best = available;
        }

        return best;
    }

    public getBodyTexture(scale: number, name: string): Texture
    {
        const atlas = this._bodies.get(scale);

        return (atlas && atlas.textures.get(name)) || null;
    }

    public getBodyFrame(scale: number, name: string): ICompanionFrame
    {
        const atlas = this._bodies.get(scale);

        return (atlas && atlas.frames.get(name)) || null;
    }

    public getEffectTexture(scale: number, name: string): Texture
    {
        const atlas = this._effects.get(scale);

        return (atlas && atlas.textures.get(name)) || null;
    }

    public getEffectFrame(scale: number, name: string): ICompanionFrame
    {
        const atlas = this._effects.get(scale);

        return (atlas && atlas.frames.get(name)) || null;
    }

    public getBodyImage(scale: number): HTMLImageElement
    {
        const atlas = this._bodies.get(scale);

        return (atlas && atlas.image) || null;
    }

    public getEffectImage(scale: number): HTMLImageElement
    {
        const atlas = this._effects.get(scale);

        return (atlas && atlas.image) || null;
    }

    public getAnimation(name: string): ICompanionAnimation
    {
        return this._animations[name] || null;
    }

    public getParticles(name: string): ICompanionParticleConfig
    {
        return this._particles[name] || null;
    }

    public addReference(): void
    {
        this._references++;
    }

    public removeReference(): void
    {
        if(this._references > 0) this._references--;
    }

    public dispose(): void
    {
        for(const atlas of [ ...this._bodies.values(), ...this._effects.values() ])
        {
            for(const texture of atlas.textures.values()) texture.destroy(false);

            atlas.textures.clear();
            atlas.source.destroy();
        }

        this._bodies.clear();
        this._effects.clear();
        this._showcase = null;
        this._state = CompanionAssetSet.STATE_FAILED;
    }

    public get key(): string
    {
        return this._key;
    }

    public get state(): number
    {
        return this._state;
    }

    public get ready(): boolean
    {
        return (this._state === CompanionAssetSet.STATE_READY);
    }

    public get hover(): ICompanionHoverConfig
    {
        return this._hover;
    }

    public get actions(): ICompanionActions
    {
        return this._actions;
    }

    public get iconUrl(): string
    {
        return this._iconUrl;
    }

    public get previewUrl(): string
    {
        return this._previewUrl;
    }

    public get references(): number
    {
        return this._references;
    }
}

export class CompanionAssetLibrary
{
    private static _sets: Map<string, CompanionAssetSet> = new Map();

    public static isValidKey(key: string): boolean
    {
        return !!key && /^[a-z0-9_]{1,64}$/.test(key);
    }

    public static getBaseUrl(key: string): string
    {
        let template = GetConfiguration().getValue<string>('companion.asset.url', '');

        if(!template) template = (GetConfiguration().getValue<string>('asset.url', '') + '/companions/%key%/');

        return template.replace(/%key%/gi, key);
    }

    public static getVersionSuffix(): string
    {
        const version = GetConfiguration().getValue<string>('companion.asset.version', '');

        if((version === null) || (version === undefined) || (String(version) === '')) return '';

        return ('?v=' + encodeURIComponent(String(version)));
    }

    public static getAssetUrl(key: string, file: string): string
    {
        if(!CompanionAssetLibrary.isValidKey(key)) return null;

        return (CompanionAssetLibrary.getBaseUrl(key) + file + CompanionAssetLibrary.getVersionSuffix());
    }

    public static get(key: string): CompanionAssetSet
    {
        if(!CompanionAssetLibrary.isValidKey(key)) return null;

        let set = CompanionAssetLibrary._sets.get(key);

        if(set) return set;

        set = new CompanionAssetSet(key, CompanionAssetLibrary.getBaseUrl(key), CompanionAssetLibrary.getVersionSuffix());

        CompanionAssetLibrary._sets.set(key, set);

        set.load();

        return set;
    }

    public static whenReady(key: string): Promise<CompanionAssetSet>
    {
        const set = CompanionAssetLibrary.get(key);

        if(!set) return Promise.resolve(null);

        return new Promise(resolve =>
        {
            const check = () =>
            {
                if(set.state === CompanionAssetSet.STATE_LOADING)
                {
                    setTimeout(check, 100);

                    return;
                }

                resolve(set.ready ? set : null);
            };

            check();
        });
    }

    public static releaseUnused(): void
    {
        for(const [ key, set ] of CompanionAssetLibrary._sets.entries())
        {
            if(set.references > 0 || set.state === CompanionAssetSet.STATE_LOADING) continue;

            set.dispose();

            CompanionAssetLibrary._sets.delete(key);
        }
    }
}
