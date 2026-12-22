import { CinematicTween } from './CinematicTween';

export const CinematicEffectType = {
    DAMAGE: 0,
    POISON: 1,
    DIZZY: 2,
    FLASH: 3,
    HEAL: 4,
    SHOCK: 5,
    LOW_HEALTH: 6,
    CLEAR: 8,
    BLUR: 9
} as const;

export class CinematicEffect
{
    public type: number = 0;
    public duration: number = 0;
    public strength: number = 0;
    public shake: boolean = false;
    public time: number = 0;
    public elapsed: number = 0;
    public opacity: number = 0;
    public transition: CinematicTween<CinematicEffect> = null;

    /** Dizzy, Blind / Flash and Blur only run while the camera is controlled. */
    public static requiresControl(type: number): boolean
    {
        return (type === CinematicEffectType.DIZZY) || (type === CinematicEffectType.FLASH) || (type === CinematicEffectType.BLUR);
    }

    /** Poison, Dizzy, Low health and Blur can stay active with a duration of 0. */
    public static canStayActive(type: number): boolean
    {
        return (type === CinematicEffectType.POISON) || (type === CinematicEffectType.DIZZY) || (type === CinematicEffectType.LOW_HEALTH) || (type === CinematicEffectType.BLUR);
    }
}
