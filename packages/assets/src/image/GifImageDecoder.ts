import { AnimatedGIF } from '@pixi/gif';
import { parseGIF } from 'gifuct-js';
import { Texture } from 'pixi.js';
import { assertSafeImage } from './ImageLimits';
import { LoadedImageResource } from './ImageResource';

export interface GifController
{
    texture: Texture;
    destroy(): void;
}

export type GifControllerFactory = (buffer: ArrayBuffer) => GifController;

const createGifController: GifControllerFactory = buffer =>
{
    const { lsd, frames } = parseGIF(buffer);
    const imageFrames = frames.filter(frame => 'image' in frame);

    assertSafeImage({ width: lsd.width, height: lsd.height, frameCount: imageFrames.length });

    // The decoder allocates by each frame's own size, so a frame must fit inside the checked screen.
    for(const { image: { descriptor } } of imageFrames)
    {
        if(((descriptor.left + descriptor.width) > lsd.width) || ((descriptor.top + descriptor.height) > lsd.height))
            throw new Error(`GIF frame ${ descriptor.width }x${ descriptor.height } at ${ descriptor.left },${ descriptor.top } is outside the ${ lsd.width }x${ lsd.height } screen`);
    }

    return AnimatedGIF.fromBuffer(buffer);
};

export const decodeGifImage = (
    bytes: Uint8Array,
    factory: GifControllerFactory = createGifController
): LoadedImageResource =>
{
    const controller = factory(Uint8Array.from(bytes).buffer);
    const texture = controller?.texture;

    if(!texture) throw new Error('The GIF decoder returned no texture');
    if(texture.source) texture.source.scaleMode = 'linear';
    if(texture.source) (texture.source as any).voltFixedScaleMode = true;

    let disposed = false;

    return {
        texture,
        format: 'gif',
        animated: true,
        dispose: () =>
        {
            if(disposed) return;

            disposed = true;
            controller.destroy();
        }
    };
};
