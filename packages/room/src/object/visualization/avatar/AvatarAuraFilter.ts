import { GlowFilter } from 'pixi-filters';
import { Filter } from 'pixi.js';

export class AvatarAuraFilter
{
    private static DISTANCE: number = 6;
    private static STRENGTH: number = 2.2;
    private static QUALITY: number = 0.3;
    private static CACHE: Map<string, Filter[]> = new Map();

    public static getFilters(value: string): Filter[]
    {
        if(!value || !/^[0-9a-fA-F]{6}$/.test(value)) return null;

        const key = value.toLowerCase();

        let filters = AvatarAuraFilter.CACHE.get(key);

        if(!filters)
        {
            filters = [ new GlowFilter({ color: parseInt(key, 16), distance: AvatarAuraFilter.DISTANCE, outerStrength: AvatarAuraFilter.STRENGTH, innerStrength: 0, quality: AvatarAuraFilter.QUALITY, alpha: 1 }) ];

            AvatarAuraFilter.CACHE.set(key, filters);
        }

        return filters;
    }
}
