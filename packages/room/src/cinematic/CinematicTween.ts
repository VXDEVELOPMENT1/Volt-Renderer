/** A linear tween of number properties to an end value; each start value is read on the first step with time. */
export class CinematicTween<T extends object>
{
    private readonly _target: T;
    private readonly _totalTime: number;
    private readonly _starts = new Map<keyof T, number>();
    private readonly _ends = new Map<keyof T, number>();
    private _time: number = 0;

    constructor(target: T, seconds: number)
    {
        this._target = target;
        this._totalTime = Math.max(0.0001, seconds);
    }

    public animate(property: keyof T, endValue: number): void
    {
        this._starts.delete(property);
        this._ends.set(property, endValue);
    }

    public advanceTime(seconds: number): void
    {
        if((seconds === 0) || this.isComplete) return;

        this._time = Math.min(this._totalTime, this._time + seconds);

        const ratio = this._time / this._totalTime;

        for(const [ property, end ] of this._ends)
        {
            if(!this._starts.has(property)) this._starts.set(property, this._target[property] as number);

            const start = this._starts.get(property);

            (this._target[property] as number) = start + (end - start) * ratio;
        }
    }

    public getEndValue(property: keyof T): number
    {
        return this._ends.get(property) ?? NaN;
    }

    public get isComplete(): boolean
    {
        return this._time >= this._totalTime;
    }

    public get totalTime(): number
    {
        return this._totalTime;
    }
}
