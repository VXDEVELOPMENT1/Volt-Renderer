import { IMessageDataWrapper, IMessageParser } from '@volt/api';
import { NewConsoleMessageParser } from './NewConsoleMessageParser';

export interface ConsoleHistoryMessage
{
    senderId: number;
    senderName: string;
    senderFigure: string;
    messageType: number;
    messageText: string;
    habbiconId: number;
    secondsSinceSent: number;
    messageId: string;
}

// AIR WIN63-202612171457-167960893 package_18/class_2274.as. One page of older console messages, oldest first.
export class ConsoleMessageHistoryParser implements IMessageParser
{
    private _chatId: number;
    private _messages: ConsoleHistoryMessage[];

    public flush(): boolean
    {
        this._chatId = 0;
        this._messages = [];

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._chatId = wrapper.readInt();

        let count = wrapper.readInt();

        while(count > 0)
        {
            const senderId = wrapper.readInt();
            const senderName = wrapper.readString();
            const senderFigure = wrapper.readString();
            let messageType = NewConsoleMessageParser.CONTENT_TEXT;
            let messageText = '';
            let habbiconId = 0;

            switch(wrapper.readInt())
            {
                case NewConsoleMessageParser.CONTENT_TEXT:
                    messageText = wrapper.readString();
                    break;
                case NewConsoleMessageParser.CONTENT_HABBICON:
                    messageType = NewConsoleMessageParser.CONTENT_HABBICON;
                    habbiconId = wrapper.readInt();
                    break;
            }

            const secondsSinceSent = wrapper.readInt();
            const messageId = wrapper.readString();

            this._messages.push({ senderId, senderName, senderFigure, messageType, messageText, habbiconId, secondsSinceSent, messageId });

            count--;
        }

        return true;
    }

    public get chatId(): number
    {
        return this._chatId;
    }

    public get messages(): ConsoleHistoryMessage[]
    {
        return this._messages;
    }
}
