import { IAssetData, IObjectVisualizationData } from '@volt/api';

export class CompanionVisualizationData implements IObjectVisualizationData
{
    public initialize(asset: IAssetData): boolean
    {
        return true;
    }

    public dispose(): void
    {
        return;
    }
}
