import { IMessageDataWrapper } from '@volt/api';

export class GroupSummary
{
    private _groupId: number;
    private _name: string;
    private _description: string;
    private _badgeCode: string;
    private _memberCount: number;
    private _role: number;
    private _homeRoomId: number;

    constructor(wrapper: IMessageDataWrapper)
    {
        this._groupId = wrapper.readInt();
        this._name = wrapper.readString();
        this._description = wrapper.readString();
        this._badgeCode = wrapper.readString();
        this._memberCount = wrapper.readInt();
        this._role = wrapper.readInt();
        this._homeRoomId = wrapper.readInt();
    }

    public get groupId(): number
    {
        return this._groupId;
    }

    public get name(): string
    {
        return this._name;
    }

    public get description(): string
    {
        return this._description;
    }

    public get badgeCode(): string
    {
        return this._badgeCode;
    }

    public get memberCount(): number
    {
        return this._memberCount;
    }

    /** 0 none, 1 member, 2 admin, 3 owner. */
    public get role(): number
    {
        return this._role;
    }

    public get homeRoomId(): number
    {
        return this._homeRoomId;
    }
}
