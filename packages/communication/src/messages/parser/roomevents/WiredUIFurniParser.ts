import { IMessageDataWrapper, IMessageParser } from '@volt/api';

/** In 2991 (open the editor of a Wired UI furni) and In 1873 (close its window). */
export class WiredUIFurniParser implements IMessageParser
{
    private _furniId: number;

    public flush(): boolean
    {
        this._furniId = 0;

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._furniId = wrapper.readInt();

        return true;
    }

    public get furniId(): number
    {
        return this._furniId;
    }
}
