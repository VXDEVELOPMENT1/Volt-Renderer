import { IMessageDataWrapper } from '@volt/api';
import { GroupSummary } from './GroupSummary';

export class GroupListEntry extends GroupSummary
{
    private _invitationId: number = 0;
    private _inviterId: number = 0;
    private _inviterName: string = '';
    private _trendingScore: number = 0;
    private _creationDate: string = '';

    constructor(wrapper: IMessageDataWrapper, listType: number)
    {
        super(wrapper);

        switch(listType)
        {
            case 3:
                this._invitationId = wrapper.readInt();
                this._inviterId = wrapper.readInt();
                this._inviterName = wrapper.readString();
                break;
            case 4:
                this._trendingScore = wrapper.readInt();
                break;
            case 5:
                this._creationDate = wrapper.readString();
                break;
        }
    }

    public get invitationId(): number
    {
        return this._invitationId;
    }

    public get inviterId(): number
    {
        return this._inviterId;
    }

    public get inviterName(): string
    {
        return this._inviterName;
    }

    public get trendingScore(): number
    {
        return this._trendingScore;
    }

    public get creationDate(): string
    {
        return this._creationDate;
    }
}
