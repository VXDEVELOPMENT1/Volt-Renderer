import { CanonicalWiredMovement } from './object/RoomObjectVariable';
import { Container, Point, PointData, Rectangle, RenderTexture, Texture } from 'pixi.js';
import { IRoomGeometry, IRoomManager, IRoomObject, IRoomObjectController, IRoomObjectVariableFxPile, IRoomRenderingCanvas } from '../../room';
import { IVector3D } from '../../utils';
import { IPetCustomPart } from '../session';
import { IFurnitureMetadata, IFurnitureMetadataEntry } from './IFurnitureMetadata';
import { IGetImageListener } from './IGetImageListener';
import { IImageResult } from './IImageResult';
import { IPetColorResult } from './IPetColorResult';
import { IRoomObjectEventManager } from './IRoomObjectEventManager';
import { IObjectData, IRoomMapData } from './object';

export interface IRoomEngine
{
    setFurnitureMetadata(roomId: number, entries: IFurnitureMetadataEntry[]): void;
    getFurnitureMetadata(roomId: number, itemId: number): IFurnitureMetadata;
    init(): Promise<void>;
    destroyRoom(roomId: number): void;
    setActiveRoomId(roomId: number): void;
    createRoomInstance(roomId: number, roomMap: IRoomMapData, initialCamera?: IVector3D): void;
    initializeRoomCamera(roomId: number, canvasId: number): void;
    getRoomInstanceDisplay(roomId: number, id: number, width: number, height: number, scale: number): Container;
    // `isFlipForced` toggles the 180 degree room flip instead of zooming;
    // `isAnimated` passes a fractional scale through without snapping it.
    setRoomInstanceRenderingCanvasScale(roomId: number, canvasId: number, level: number, point?: PointData, offsetPoint?: PointData, isFlipForced?: boolean, isAnimated?: boolean): void;
    setRoomInstanceRenderingCanvasMask(roomId: number, canvasId: number, flag: boolean): void;
    getRoomInstanceRenderingCanvas(roomId: number, canvasId?: number): IRoomRenderingCanvas;
    getRoomInstanceRenderingCanvasOffset(roomId: number, canvasId?: number): Point;
    setRoomInstanceRenderingCanvasOffset(roomId: number, canvasId: number, point: Point): boolean;
    getRoomInstanceRenderingCanvasScale(roomId?: number, canvasId?: number): number;
    getRoomInstanceRenderingCanvasIsFlipped(roomId?: number, canvasId?: number): boolean;
    initializeRoomInstanceRenderingCanvas(roomId: number, canvasId: number, width: number, height: number): void;
    updateRoomInstancePlaneVisibility(roomId: number, wallVisible: boolean, floorVisible?: boolean): boolean;
    updateRoomInstancePlaneThickness(roomId: number, wallThickness: number, floorThickness: number): boolean;
    updateRoomInstancePlaneType(roomId: number, floorType?: string, wallType?: string, landscapeType?: string, forceUpdate?: boolean): boolean;
    updateAreaHide(roomId: number, furniId: number, on: boolean, rootX: number, rootY: number, width: number, length: number, invert: boolean): boolean;
    updateObjectRoomColor(roomId: number, color: number, light: number, backgroundOnly: boolean): boolean;
    getRoomInstanceGeometry(roomId: number, canvasId?: number): IRoomGeometry;
    getRoomInstanceVariable<T>(roomId: number, key: string): T;
    getTotalObjectsForManager(roomId: number, category: number): number;
    getRoomObject(roomId: number, objectId: number, category: number): IRoomObjectController;
    getRoomObjectByIndex(roomId: number, index: number, category: number): IRoomObjectController;
    removeRoomObjectFloor(roomId: number, objectId: number, userId?: number, dispatchToWiredHandler?: boolean): void;
    removeRoomObjectWall(roomId: number, objectId: number, userId?: number): void;
    removeRoomObjectUser(roomId: number, objectId: number): void;
    addRoomObjectCompanion(roomId: number, ownerIndex: number, assetKey: string, isOwn: boolean, animate: boolean): boolean;
    removeRoomObjectCompanion(roomId: number, ownerIndex: number, animate: boolean): void;
    showRoomObjectCompanionReward(roomId: number, ownerIndex: number, amount: number): boolean;
    getRoomObjectCompanion(roomId: number, ownerIndex: number): IRoomObjectController;
    updateRoomObjectUserAura(roomId: number, objectId: number, aura: string): boolean;
    getRoomObjects(roomId: number, category: number): IRoomObject[];
    getRoomObjectCount(roomId: number, categoryId: number): number;
    getRoomObjectBoundingRectangle(roomId: number, objectId: number, category: number, canvasId: number, cropTop?: boolean): Rectangle;
    getRoomObjectScreenLocation(roomId: number, objectId: number, objectType: number, canvasId?: number): Point;
    getRoomLocationScreenPoint(roomId: number, location: IVector3D, canvasId?: number): Point;
    setRoomObjectVariableFxPile(roomId: number, objectId: number, category: number, pile: IRoomObjectVariableFxPile | null): boolean;
    getGenericRoomObjectImage(type: string, value: string, direction: IVector3D, scale: number, listener: IGetImageListener, bgColor?: number, extras?: string, objectData?: IObjectData, state?: number, frameCount?: number, posture?: string, originalId?: number): IImageResult;
    clearRoomObjectImageCache(type?: string): void;
    getFurnitureFloorIconUrl(typeId: number): string;
    getFurnitureFloorIcon(typeId: number, listener: IGetImageListener, extras?: string, objectData?: IObjectData): IImageResult;
    getFurnitureWallIconUrl(typeId: number, extra?: string): string;
    getFurnitureWallIcon(typeId: number, listener: IGetImageListener, extras?: string): IImageResult;
    updateRoomObjectWallLocation(roomId: number, objectId: number, location: IVector3D, targetLocation?: IVector3D, duration?: number): boolean;
    addRoomObjectUser(roomId: number, objectId: number, location: IVector3D, direction: IVector3D, headDirection: number, type: number, figure: string): boolean;
    updateRoomObjectUserLocation(roomId: number, objectId: number, location: IVector3D, targetLocation: IVector3D, canStandUp?: boolean, baseY?: number, direction?: IVector3D, headDirection?: number, skipLocationFix?: boolean, isSlide?: boolean, duration?: number, canonicalWired?: CanonicalWiredMovement): boolean;
    addFurnitureFloor(roomId: number, id: number, typeId: number, location: IVector3D, direction: IVector3D, state: number, objectData: IObjectData, extra?: number, expires?: number, usagePolicy?: number, ownerId?: number, ownerName?: string, synchronized?: boolean, realRoomObject?: boolean, sizeZ?: number): boolean;
    addFurnitureFloorByTypeName(roomId: number, id: number, typeName: string, location: IVector3D, direction: IVector3D, state: number, objectData: IObjectData, extra?: number, expires?: number, usagePolicy?: number, ownerId?: number, ownerName?: string, synchronized?: boolean, realRoomObject?: boolean, sizeZ?: number): boolean;
    addFurnitureWall(roomId: number, id: number, typeId: number, location: IVector3D, direction: IVector3D, state: number, extra: string, expires?: number, usagePolicy?: number, ownerId?: number, ownerName?: string, realRoomObject?: boolean): boolean;
    initalizeTemporaryObjectsByType(type: string, contentLoaded: boolean): void;
    updateRoomObjectFloor(roomId: number, objectId: number, location: IVector3D, direction: IVector3D, state: number, data: IObjectData, extra?: number): boolean;
    updateFurnitureColor(roomId: number, objectIds: number[], red: number, green: number, blue: number): void;
    updateRoomObjectWall(roomId: number, objectId: number, location: IVector3D, direction: IVector3D, state: number, extra?: string): boolean;
    updateRoomObjectUserAction(roomId: number, objectId: number, action: string, value: number, parameter?: string): boolean;
    updateRoomObjectUserFigure(roomId: number, objectId: number, figure: string, gender?: string, subType?: string, isRiding?: boolean): boolean;
    updateRoomObjectUserEffect(roomId: number, objectId: number, effectId: number, delay?: number): boolean;
    updateRoomObjectUserGesture(roomId: number, objectId: number, gestureId: number): boolean;
    updateRoomObjectUserPosture(roomId: number, objectId: number, type: string, parameter?: string): boolean;
    getFurnitureFloorImage(typeId: number, direction: IVector3D, scale: number, listener: IGetImageListener, bgColor?: number, extras?: string, state?: number, frameCount?: number, objectData?: IObjectData): IImageResult;
    getFurnitureWallImage(typeId: number, direction: IVector3D, scale: number, listener: IGetImageListener, bgColor?: number, extras?: string, state?: number, frameCount?: number): IImageResult;
    getRoomObjectImage(roomId: number, objectId: number, category: number, direction: IVector3D, scale: number, listener: IGetImageListener, bgColor?: number): IImageResult;
    getRoomObjectPetImage(typeId: number, paletteId: number, color: number, direction: IVector3D, scale: number, listener: IGetImageListener, headOnly?: boolean, bgColor?: number, customParts?: IPetCustomPart[], posture?: string): IImageResult;
    getFurnitureFloorName(typeId: number): string;
    getFurnitureWallName(typeId: number, extra?: string): string;
    selectRoomObject(roomId: number, objectId: number, objectCategory: number): void;
    setSelectedAvatar(roomId: number, objectId: number): void;
    clearSelectedAvatar(roomId: number): void;
    cancelRoomObjectInsert(): void;
    getPetColorResult(petIndex: number, paletteIndex: number): IPetColorResult;
    getPetColorResultsForTag(petIndex: number, tagName: string): IPetColorResult[];
    cancelRoomObjectPlacement(): void;
    useRoomObject(objectId: number, category: number): boolean;
    objectInitialized(roomId: string, objectId: number, category: number): void;
    changeObjectModelData(roomId: number, objectId: number, category: number, numberKey: string, numberValue: number): boolean;
    changeObjectState(roomId: number, objectId: number, category: number): void;
    processRoomObjectOperation(objectId: number, category: number, operation: string): boolean;
    rotateActiveObjectPreview(positive: boolean): boolean;
    modifyRoomObjectDataWithMap(objectId: number, category: number, operation: string, data: Map<string, string>): boolean
    modifyRoomObjectData(objectId: number, category: number, colorHex: string, data: string): boolean
    processRoomObjectPlacement(placementSource: string, id: number, category: number, typeId: number, legacyString?: string, stuffData?: IObjectData, state?: number, frameNumber?: number, posture?: string): boolean;
    dispatchMouseEvent(canvasId: number, x: number, y: number, type: string, altKey: boolean, ctrlKey: boolean, shiftKey: boolean, buttonDown: boolean): void;
    createTextureFromRoom(roomId: number, canvasId?: number, bounds?: Rectangle): Texture;
    saveTextureAsScreenshot(texture: RenderTexture, saveAsThumbnail?: boolean): Promise<void>;
    saveBase64AsScreenshot(base64: string, saveAsThumbnail?: boolean): void;
    deleteRoomObject(objectId: number, objectCategory: number): boolean;
    readonly roomManager: IRoomManager;
    readonly objectEventHandler: IRoomObjectEventManager;
    readonly activeRoomId: number;
    readonly selectedAvatarId: number;
    readonly isDecorating: boolean;
    /** AIR: the room's ConfigurationItemStates let every visitor move furni. */
    readonly activeRoomHasFreeFurniMovementsMode: boolean;
    /** AIR: the room's ConfigurationItemStates disable the `:chooser` user list for non-controllers. */
    readonly activeRoomHasChooserDisabled: boolean;
    /** The room's ConfigurationItemStates block the photo camera. */
    readonly activeRoomHasCameraDisabled: boolean;
    setRoomBackgroundColor(roomId: number, color: number): void;
    /** AIR: the room's ConfigurationItemStates hide the pass and drop hand item buttons. */
    readonly activeRoomHasHanditemControlBlocked: boolean;
    /** AIR: the room's ConfigurationItemStates hide the sprite layers tagged `invisible`. */
    readonly activeRoomHasInvisibleFurni: boolean;
    moveBlocked: boolean;
    /** Asked before a click on the floor makes the own avatar walk. True takes the click, so the avatar stays. */
    tileClickHandler: ((roomId: number, x: number, y: number) => boolean) | null;
    isAreaSelectionMode(): boolean;
    whereYouClickIsWhereYouGo(): boolean;
    /** What the room's wired asked this player's clicks on avatars and furni to do; forgotten with the room. */
    setWiredClickSettings(userOption: number, furniOption: number): void;
    readonly wiredClickUserOption: number;
    readonly wiredClickFurniOption: number;
}
