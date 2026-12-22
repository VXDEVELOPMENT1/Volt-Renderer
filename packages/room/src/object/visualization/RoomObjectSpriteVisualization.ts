import { IGraphicAssetCollection, IObjectVisualizationData, IRoomGeometry, IRoomObjectController, IRoomObjectSprite, IRoomObjectSpriteVisualization, RoomObjectSpriteData } from '@volt/api';
import { TextureUtils } from '@volt/utils';
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { RoomPlaneDisplay } from '../../renderer/utils/RoomPlaneDisplay';
import { GetDarknessAlphaTexture } from './DarknessAlphaTexture';
import { RoomObjectSprite } from './RoomObjectSprite';

export class RoomObjectSpriteVisualization implements IRoomObjectSpriteVisualization
{
    private static VISUALIZATION_COUNTER: number = 0;

    private _id: number = RoomObjectSpriteVisualization.VISUALIZATION_COUNTER++;
    private _object: IRoomObjectController = null;
    private _asset: IGraphicAssetCollection = null;
    private _sprites: IRoomObjectSprite[] = [];

    protected _scale: number = -1;

    private _updateObjectCounter: number = -1;
    private _updateModelCounter: number = -1;
    private _updateSpriteCounter: number = -1;

    public initialize(data: IObjectVisualizationData): boolean
    {
        return false;
    }

    public update(geometry: IRoomGeometry, time: number, update: boolean, skipUpdate: boolean): void
    {
        return;
    }

    protected reset(): void
    {
        this._scale = -1;
    }

    public dispose(): void
    {
        if(this._sprites)
        {
            while(this._sprites.length)
            {
                const sprite = (this._sprites[0] as RoomObjectSprite);

                if(sprite) sprite.dispose();

                this._sprites.shift();
            }

            this._sprites = null;
        }

        this._object = null;
        this._asset = null;
    }

    public getSprite(index: number): IRoomObjectSprite
    {
        if((index >= 0) && (index < this._sprites.length)) return this._sprites[index];

        return null;
    }

    public getSpriteList(): RoomObjectSpriteData[]
    {
        return null;
    }

    public createSprite(): IRoomObjectSprite
    {
        return this.createSpriteAtIndex(this._sprites.length);
    }

    public createSpriteAtIndex(index: number): IRoomObjectSprite
    {
        const sprite = new RoomObjectSprite();

        if(index >= this._sprites.length)
        {
            this._sprites.push(sprite);
        }
        else
        {
            this._sprites.splice(index, 0, sprite);
        }

        return sprite;
    }

    protected createSprites(count: number): void
    {
        while(this._sprites.length > count)
        {
            const sprite = this._sprites[(this._sprites.length - 1)] as RoomObjectSprite;

            if(sprite) sprite.dispose();

            this._sprites.pop();
        }

        while(this._sprites.length < count)
        {
            this._sprites.push(new RoomObjectSprite());
        }
    }

    public get image(): Texture
    {
        return this.getImage();
    }

    public getImage(): Texture
    {
        const boundingRectangle = this.getBoundingRectangle();

        if((boundingRectangle.width * boundingRectangle.height) === 0) return null;

        const spriteCount = this.totalSprites;
        const spriteList: IRoomObjectSprite[] = [];

        let index = 0;

        while(index < spriteCount)
        {
            const objectSprite = this.getSprite(index);

            if(objectSprite && objectSprite.visible && objectSprite.texture) spriteList.push(objectSprite);

            index++;
        }

        spriteList.sort((a, b) =>
        {
            return b.relativeDepth - a.relativeDepth;
        });

        const container = new Container();

        index = 0;

        while(index < spriteList.length)
        {
            const objectSprite = spriteList[index];
            const texture = objectSprite.texture;

            if(objectSprite.planeDrawData)
            {
                // A room plane drawn from its tile: same display the canvas uses, under a tinted holder.
                const holder = new Container();
                const display = new RoomPlaneDisplay();

                display.setData(objectSprite.planeDrawData);

                holder.addChild(display);
                holder.alpha = (objectSprite.alpha / 255);
                holder.tint = objectSprite.color;
                holder.x = objectSprite.offsetX;
                holder.y = objectSprite.offsetY;
                holder.blendMode = objectSprite.blendMode;
                holder.filters = objectSprite.filters;

                container.addChild(holder);
            }
            else if(texture)
            {
                const sprite = new Sprite((objectSprite.blendMode === 'add') ? GetDarknessAlphaTexture(texture) : texture);

                sprite.alpha = (objectSprite.alpha / 255);
                sprite.tint = objectSprite.color;
                sprite.x = objectSprite.offsetX;
                sprite.y = objectSprite.offsetY;
                sprite.blendMode = objectSprite.blendMode;
                sprite.filters = objectSprite.filters;

                const scale = ((objectSprite.scale > 0) ? objectSprite.scale : 1);

                sprite.scale.set((objectSprite.flipH ? -scale : scale), (objectSprite.flipV ? -scale : scale));

                container.addChild(sprite);
            }

            index++;
        }

        const renderTexture = TextureUtils.generateTexture({
            target: container,
            resolution: 1
        });

        container.destroy({ children: true });

        return renderTexture;
    }

    protected get firstSpriteTopCrop(): number
    {
        return 0;
    }

    public getBoundingRectangle(cropTop: boolean = false): Rectangle
    {
        const totalSprites = this.totalSprites;

        // AIR grows the rectangle by its edges: setting left or top keeps the right and bottom edge, where moving x or y
        // would shift the whole rectangle. Only sprite 0 starts it, so without that sprite it grows from (0, 0).
        let left = 0;
        let top = 0;
        let right = 0;
        let bottom = 0;
        let iterator = 0;

        while(iterator < totalSprites)
        {
            const sprite = this.getSprite(iterator);

            if(sprite && sprite.texture && sprite.visible)
            {
                const scale = ((sprite.scale > 0) ? sprite.scale : 1);
                const width = (sprite.width * scale);
                const height = (sprite.height * scale);
                const offsetX = ((sprite.flipH) ? (-(width) + sprite.offsetX) : sprite.offsetX);
                const offsetY = ((sprite.flipV) ? (-(height) + sprite.offsetY) : sprite.offsetY);

                if(iterator === 0)
                {
                    left = offsetX;
                    top = offsetY + (cropTop ? (this.firstSpriteTopCrop * scale) : 0);
                    right = (offsetX + width);
                    bottom = (offsetY + height);
                }
                else
                {
                    if(offsetX < left) left = offsetX;

                    if(offsetY < top) top = offsetY;

                    if((offsetX + width) > right) right = (offsetX + width);

                    if((offsetY + height) > bottom) bottom = (offsetY + height);
                }
            }

            iterator++;
        }

        return new Rectangle(left, top, (right - left), (bottom - top));
    }

    public get instanceId(): number
    {
        return this._id;
    }

    public get object(): IRoomObjectController
    {
        return this._object;
    }

    public set object(object: IRoomObjectController)
    {
        this._object = object;
    }

    public get asset(): IGraphicAssetCollection
    {
        return this._asset;
    }

    public set asset(asset: IGraphicAssetCollection)
    {
        if(this._asset) this._asset.removeReference();

        this._asset = asset;

        if(this._asset) this._asset.addReference();
    }

    public get sprites(): IRoomObjectSprite[]
    {
        return this._sprites;
    }

    public get totalSprites(): number
    {
        return this._sprites.length;
    }

    public get updateObjectCounter(): number
    {
        return this._updateObjectCounter;
    }

    public set updateObjectCounter(count: number)
    {
        this._updateObjectCounter = count;
    }

    public get updateModelCounter(): number
    {
        return this._updateModelCounter;
    }

    public set updateModelCounter(count: number)
    {
        this._updateModelCounter = count;
    }

    public get updateSpriteCounter(): number
    {
        return this._updateSpriteCounter;
    }

    public set updateSpriteCounter(count: number)
    {
        this._updateSpriteCounter = count;
    }

    public get spriteCount(): number
    {
        return this._sprites.length;
    }
}
