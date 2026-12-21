import { IVector3D } from '@volt/api';

export class CompanionEffects
{
    public static LEVEL_OFF: number = 0;
    public static LEVEL_LOW: number = 1;
    public static LEVEL_MEDIUM: number = 2;
    public static LEVEL_HIGH: number = 3;

    private static _level: number = CompanionEffects.LEVEL_HIGH;
    private static _active: number = 0;
    private static _focus: IVector3D = null;

    public static get level(): number
    {
        return CompanionEffects._level;
    }

    public static set level(level: number)
    {
        const value = Math.round(Number(level));

        CompanionEffects._level = isFinite(value) ? Math.max(CompanionEffects.LEVEL_OFF, Math.min(CompanionEffects.LEVEL_HIGH, value)) : CompanionEffects.LEVEL_HIGH;
    }

    public static get focus(): IVector3D
    {
        return CompanionEffects._focus;
    }

    public static set focus(focus: IVector3D)
    {
        CompanionEffects._focus = focus;
    }

    public static get active(): number
    {
        return CompanionEffects._active;
    }

    public static register(): void
    {
        CompanionEffects._active++;
    }

    public static unregister(): void
    {
        if(CompanionEffects._active > 0) CompanionEffects._active--;
    }

    public static resolve(location: IVector3D, isOwn: boolean): number
    {
        let level = CompanionEffects._level;

        if(level === CompanionEffects.LEVEL_OFF) return level;

        if(CompanionEffects._active > 12) level = Math.min(level, CompanionEffects.LEVEL_LOW);
        else if(CompanionEffects._active > 6) level = Math.min(level, CompanionEffects.LEVEL_MEDIUM);

        if(!isOwn && location && CompanionEffects._focus)
        {
            const dx = location.x - CompanionEffects._focus.x;
            const dy = location.y - CompanionEffects._focus.y;

            if(((dx * dx) + (dy * dy)) > 64) level = Math.max(CompanionEffects.LEVEL_LOW, level - 1);
        }

        return level;
    }

    public static quality(values: { high: number, medium: number, low: number }, level: number): number
    {
        if(!values) return 0;

        switch(level)
        {
            case CompanionEffects.LEVEL_HIGH: return values.high;
            case CompanionEffects.LEVEL_MEDIUM: return values.medium;
            case CompanionEffects.LEVEL_LOW: return values.low;
            default: return 0;
        }
    }
}
