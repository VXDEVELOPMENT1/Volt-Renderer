import { CanonicalWiredMovement, IsBuildersClubFurniId, IsTemporaryFurniId, IFurnitureMetadata, IFurnitureMetadataEntry, IFurnitureStackingHeightMap, IGetImageListener, IImageResult, ILegacyWallGeometry, IObjectData, IPetColorResult, IPetCustomPart, IRoomAreaSelectionManager, IRoomContentListener, IRoomContentLoader, IRoomCreator, IRoomEngine, IRoomEngineServices, IRoomGeometry, IRoomInstance, IRoomObjectVariableFxPile, IRoomObjectVariableFxPileHolder, IRoomManager, IRoomManagerListener, IRoomObject, IRoomObjectController, IRoomRenderer, IRoomRenderingCanvas, IRoomSessionManager, ISelectedRoomObjectData, ISessionDataManager, ITileObjectMap, IUpdateReceiver, IVector3D, LegacyDataType, MapDataType, MouseEventType, ObjectDataFactory, PetFigureData, RoomControllerLevel, RoomObjectCategory, RoomObjectOperationType, RoomObjectUserType, RoomObjectVariable, RoomObjectVisualizationType, ToolbarIconEnum } from '@volt/api';
import { GetAvatarRenderManager } from '@volt/avatar';
import { GetCommunication, RenderRoomMessageComposer, RenderRoomThumbnailMessageComposer } from '@volt/communication';
import { GetConfiguration } from '@volt/configuration';
import { BadgeImageReadyEvent, GetEventDispatcher, VoltToolbarAnimateIconEvent, RoomBackgroundColorEvent, RoomDragEvent, RoomEngineAreaHideStateEvent, RoomEngineEvent, RoomEngineObjectEvent, RoomZoomEvent, RoomObjectEvent, RoomObjectFurnitureActionEvent, RoomObjectMouseEvent, RoomSessionEvent, RoomToObjectOwnAvatarMoveEvent } from '@volt/events';
import { GetRoomSessionManager, GetSessionDataManager } from '@volt/session';
import { GetRenderer, GetTexturePool, GetTickerTime, VoltLogger, NumberBank, TextureUtils, Vector3d } from '@volt/utils';
import { WebGLRenderer, Container, Matrix, Point, PointData, Rectangle, RenderTexture, Sprite, Texture, Ticker } from 'pixi.js';
import { DEFAULT_WIRED_CLICK_SETTINGS, normalizeWiredClickSettings, WIRED_CLICK_FURNI_PASS_THROUGH, WIRED_CLICK_USER_PASS_THROUGH, WiredClickSettings } from './utils/WiredClickSettings';
import { CINEMATIC_CAMERA_FREE, CinematicCameraController, ICinematicCameraHost, ICinematicCameraState, ICinematicOperation } from './cinematic';
import { GetRoomContentLoader } from './GetRoomContentLoader';
import { GetRoomManager } from './GetRoomManager';
import { GetRoomMessageHandler } from './GetRoomMessageHandler';
import { GetRoomObjectLogicFactory } from './GetRoomObjectLogicFactory';
import { IRoomGameInputHandler } from './IRoomGameInputHandler';
import { ImageResult } from './ImageResult';
import { RoomInstance } from './RoomInstance';
import { RoomObjectEventHandler } from './RoomObjectEventHandler';
import { buildRoomObjectImageKey, DisposableTexture, RoomObjectImageCache, SharedImageResult } from './RoomObjectImageCache';
import { RoomVariableEnum } from './RoomVariableEnum';
import { ObjectAvatarCarryObjectUpdateMessage, ObjectAvatarChatUpdateMessage, ObjectAvatarDanceUpdateMessage, ObjectAvatarEffectUpdateMessage, ObjectAvatarExperienceUpdateMessage, ObjectAvatarExpressionUpdateMessage, ObjectAvatarFigureUpdateMessage, ObjectAvatarFlatControlUpdateMessage, ObjectAvatarGestureUpdateMessage, ObjectAvatarGuideStatusUpdateMessage, ObjectAvatarHabbiconUpdateMessage, ObjectAvatarMutedUpdateMessage, ObjectAvatarOwnMessage, ObjectAvatarPetGestureUpdateMessage, ObjectAvatarPlayerValueUpdateMessage, ObjectAvatarPlayingGameUpdateMessage, ObjectAvatarPostureUpdateMessage, ObjectAvatarSignUpdateMessage, ObjectAvatarSleepUpdateMessage, ObjectAvatarTypingUpdateMessage, ObjectAvatarUpdateMessage, ObjectAvatarUseObjectUpdateMessage, ObjectDataUpdateMessage, ObjectGroupBadgeUpdateMessage, ObjectHeightUpdateMessage, ObjectItemDataUpdateMessage, ObjectModelDataUpdateMessage, ObjectMoveUpdateMessage, ObjectRoomColorUpdateMessage, ObjectRoomFloorHoleUpdateMessage, ObjectRoomMaskUpdateMessage, ObjectRoomPlanePropertyUpdateMessage, ObjectRoomPlaneVisibilityUpdateMessage, ObjectRoomUpdateMessage, ObjectStateUpdateMessage, RoomObjectUpdateMessage } from './messages';
import { AvatarVisualization, CompanionAssetLibrary, CompanionEffects, CompanionLogic, RoomLogic, RoomMapData, RoomPlane, RoomVisualization } from './object';
import { RoomRenderer } from './renderer';
import { RoomAreaSelectionManager, RoomCamera, RoomData, RoomEnterEffect, RoomFurnitureData, RoomGeometry, RoomInstanceData, RoomObjectBadgeImageAssetListener } from './utils';

export class RoomEngine implements IRoomEngine, IRoomCreator, IRoomEngineServices, IRoomManagerListener, IRoomContentListener, IUpdateReceiver
{
    public static ROOM_OBJECT_ID: number = -1;
    public static ROOM_OBJECT_TYPE: string = 'room';
    private _areaHideHoleCounts = new Map<string, number>();

    public static CURSOR_OBJECT_ID: number = -2;
    public static CURSOR_OBJECT_TYPE: string = 'tile_cursor';

    public static ARROW_OBJECT_ID: number = -3;
    public static ARROW_OBJECT_TYPE: string = 'selection_arrow';

    /** AIR room object categories of the SnowWar snowball and its splash. */
    public static SNOWWAR_SNOWBALL_CATEGORY: number = 201;
    public static SNOWWAR_SPLASH_CATEGORY: number = 202;

    public static OVERLAY: string = 'overlay';
    public static OBJECT_ICON_SPRITE: string = 'object_icon_sprite';

    private static DRAG_THRESHOLD: number = 15;
    private static TEMPORARY_ROOM: string = 'temporary_room';

    private _roomContentLoader: IRoomContentLoader = GetRoomContentLoader();
    private _roomSessionManager: IRoomSessionManager = GetRoomSessionManager();
    private _sessionDataManager: ISessionDataManager = GetSessionDataManager();
    private _roomManager: IRoomManager = GetRoomManager();

    private _roomObjectEventHandler: RoomObjectEventHandler = new RoomObjectEventHandler(this);
    private _imageObjectIdBank: NumberBank = new NumberBank(1000);
    private _imageCallbacks: Map<string, IGetImageListener[]> = new Map();
    private _imageCache: RoomObjectImageCache = new RoomObjectImageCache();
    private _thumbnailObjectIdBank: NumberBank = new NumberBank(1000);
    private _thumbnailCallbacks: Map<string, IGetImageListener[]> = new Map();
    private _activeRoomId: number = -1;
    private _activeRoomActiveCanvas: number = -1;
    private _activeRoomActiveCanvasMouseX: number = 0;
    private _activeRoomActiveCanvasMouseY: number = 0;
    private _activeRoomIsDragged: boolean = false;
    private _activeRoomWasDragged: boolean = false;
    private _activeRoomDragStartX: number = 0;
    private _activeRoomDragStartY: number = 0;
    private _activeRoomDragX: number = 0;
    private _activeRoomDragY: number = 0;
    private _moveBlocked: boolean = false;
    private _tileClickHandler: ((roomId: number, x: number, y: number) => boolean) | null = null;
    private _wiredClickSettings: WiredClickSettings = DEFAULT_WIRED_CLICK_SETTINGS;
    private _cinematicCameras: Map<number, CinematicCameraController> = new Map();
    private _cinematicControl: Map<number, ICinematicCameraState> = new Map();
    private _pendingCinematicOperations: Map<number, ICinematicOperation[]> = new Map();
    private _cinematicHost: ICinematicCameraHost = null;
    private _roomDraggingAlwaysCenters: boolean = false;
    private _roomAllowsDragging: boolean = true;
    private _initializedCameraCanvases = new WeakSet<IRoomRenderingCanvas>();
    private _pendingRoomCamera: { roomId: number, canvasId: number } = null;
    private _roomDatas: Map<number, RoomData> = new Map();
    private _roomsWithInitializedObjects: Set<number> = new Set();
    private _furnitureMetadata: Map<number, Map<number, IFurnitureMetadata>> = new Map();
    private _initializedRooms: Set<number> = new Set();
    private _roomInstanceDatas: Map<number, RoomInstanceData> = new Map();
    private _skipFurnitureCreationForNextFrame: boolean = false;
    private _mouseCursorUpdate: boolean = false;
    private _badgeListenerObjects: Map<string, RoomObjectBadgeImageAssetListener[]> = new Map();
    private _badgeImageReadyCallback: (event: BadgeImageReadyEvent) => void = null;
    private _areaSelectionManager: IRoomAreaSelectionManager = new RoomAreaSelectionManager(this);
    private _roomSessionEventCallback: (event: RoomSessionEvent) => void = null;

    public async init(): Promise<void>
    {
        this.setPlaneRenderMode(GetConfiguration().getValue<boolean>('room.planes.direct', true));
        GetRoomObjectLogicFactory().registerEventFunction(event => this.processRoomObjectEvent(event));

        this._roomSessionEventCallback = (event: RoomSessionEvent) => this.onRoomSessionEvent(event);
        GetEventDispatcher().addEventListener<RoomSessionEvent>(RoomSessionEvent.STARTED, this._roomSessionEventCallback);
        GetEventDispatcher().addEventListener<RoomSessionEvent>(RoomSessionEvent.ENDED, this._roomSessionEventCallback);

        await GetRoomMessageHandler().init();
        await this._roomContentLoader.init();
        await this._roomManager.init(this);

        for(const roomData of this._roomDatas.values())
        {
            if(!roomData) continue;

            this.createRoomInstance(roomData.roomId, roomData.data);
        }

        this._roomContentLoader.setIconListener(this);

        this._roomManager.addUpdateCategory(RoomObjectCategory.FLOOR);
        this._roomManager.addUpdateCategory(RoomObjectCategory.WALL);
        this._roomManager.addUpdateCategory(RoomObjectCategory.UNIT);
        this._roomManager.addUpdateCategory(RoomObjectCategory.CURSOR);
        this._roomManager.addUpdateCategory(RoomObjectCategory.ROOM);
        this._roomManager.addUpdateCategory(RoomObjectCategory.COMPANION);
    }

    private onRoomSessionEvent(event: RoomSessionEvent): void
    {
        if(!(event instanceof RoomSessionEvent)) return;

        switch(event.type)
        {
            case RoomSessionEvent.STARTED:
                GetRoomMessageHandler().setRoomId(event.session.roomId);
                return;
            case RoomSessionEvent.ENDED:
                GetRoomMessageHandler().clearRoomId();
                this.removeRoomInstance(event.session.roomId);
                return;
        }
    }

    public dispose(): void
    {
        if(this._roomSessionEventCallback)
        {
            GetEventDispatcher().removeEventListener(RoomSessionEvent.STARTED, this._roomSessionEventCallback);
            GetEventDispatcher().removeEventListener(RoomSessionEvent.ENDED, this._roomSessionEventCallback);
            this._roomSessionEventCallback = null;
        }

        GetRoomMessageHandler().dispose();

        for(const roomId of this._roomDatas.keys())
        {
            this.removeRoomInstance(roomId);
        }

        this._roomDatas.clear();
        this._roomInstanceDatas.clear();
        this._imageCallbacks.clear();
        this._thumbnailCallbacks.clear();
        this._badgeListenerObjects.clear();
        this.removeIdleBadgeImageListener();
        this.clearRoomObjectImageCache();
    }

    public setActiveRoomId(roomId: number): void
    {
        // A wired click setting belongs to the room that sent it.
        if(roomId !== this._activeRoomId) this._wiredClickSettings = DEFAULT_WIRED_CLICK_SETTINGS;

        this._activeRoomId = roomId;
    }

    public setWiredClickSettings(userOption: number, furniOption: number): void
    {
        this._wiredClickSettings = normalizeWiredClickSettings(userOption, furniOption);
    }

    public get wiredClickUserOption(): number
    {
        if(this._cinematicControl.get(this._activeRoomId)?.allowClickUsers === false) return WIRED_CLICK_USER_PASS_THROUGH;

        return this._wiredClickSettings.userOption;
    }

    public get wiredClickFurniOption(): number
    {
        if(this._cinematicControl.get(this._activeRoomId)?.allowClickFurni === false) return WIRED_CLICK_FURNI_PASS_THROUGH;

        return this._wiredClickSettings.furniOption;
    }

    /** Runs the operations of a cinematic Wired packet; they wait until the room canvas exists. */
    public applyCinematicOperations(roomId: number, operations: readonly ICinematicOperation[]): void
    {
        if(!GetRoomSessionManager().getSession(roomId)) return;

        if(!this.getRoomInstanceRenderingCanvas(roomId, 1))
        {
            const pending = this._pendingCinematicOperations.get(roomId) ?? [];

            pending.push(...operations);
            this._pendingCinematicOperations.set(roomId, pending);

            return;
        }

        const camera = this.getCinematicCamera(roomId);

        for(const operation of operations) camera.applyOperation(operation);
    }

    public getCinematicCameraState(roomId: number = this._activeRoomId): ICinematicCameraState
    {
        return this._cinematicCameras.get(roomId)?.state ?? CINEMATIC_CAMERA_FREE;
    }

    /** Height share of each letterbox bar, 0 to 1. */
    public getCinematicLetterbox(roomId: number = this._activeRoomId): number
    {
        return this._cinematicCameras.get(roomId)?.letterbox ?? 0;
    }

    /** True while a Wired camera holds the room camera, including the zoom back after it ends. */
    public isCinematicCameraControlled(roomId: number = this._activeRoomId): boolean
    {
        return this._cinematicControl.has(roomId);
    }

    /** Call before a zoom by hand: false when the Wired camera does not allow it. */
    public prepareCinematicManualZoom(roomId: number = this._activeRoomId): boolean
    {
        return this._cinematicCameras.get(roomId)?.prepareManualZoom() ?? true;
    }

    private getCinematicCamera(roomId: number): CinematicCameraController
    {
        let camera = this._cinematicCameras.get(roomId);

        if(!camera)
        {
            camera = new CinematicCameraController(roomId, this.cinematicHost);
            this._cinematicCameras.set(roomId, camera);
        }

        return camera;
    }

    private get cinematicHost(): ICinematicCameraHost
    {
        if(this._cinematicHost) return this._cinematicHost;

        this._cinematicHost = {
            getCanvas: roomId => this.getRoomInstanceRenderingCanvas(roomId, 1),
            setCanvasScale: (roomId, scale) => this.setRoomInstanceRenderingCanvasScale(roomId, 1, scale, null, null, false, true),
            getObjectScreenLocation: (roomId, objectId, category) => this.getRoomObjectScreenLocation(roomId, objectId, category, 1),
            getObjectCenterOffset: (roomId, objectId, category, figureBounds) =>
            {
                const visualization = this.getRoomObject(roomId, objectId, category)?.visualization;
                const rectangle = (figureBounds && (visualization instanceof AvatarVisualization)) ? visualization.figureBounds : visualization?.getBoundingRectangle(true);

                if(!rectangle || (rectangle.width <= 0) || (rectangle.height <= 0)) return null;

                return new Point(rectangle.x + rectangle.width / 2, rectangle.y + rectangle.height / 2);
            },
            getBackgroundColor: roomId => this.getRoomInstance(roomId)?.model.getValue<number>(RoomVariableEnum.BACKGROUND_COLOR) ?? 0,
            getObjectInstanceId: (roomId, objectId, category) => this.getRoomObject(roomId, objectId, category)?.instanceId ?? -1,
            getObjectIds: (roomId, category) => (this.getRoomObjects(roomId, category) ?? []).map(object => ({ objectId: object.id, instanceId: object.instanceId })),
            setControl: (roomId, engineControlled, state) =>
            {
                if(engineControlled) this._cinematicControl.set(roomId, state);
                else this._cinematicControl.delete(roomId);
            }
        };

        return this._cinematicHost;
    }

    private updateCinematicCameras(deltaTime: number): void
    {
        for(const [ roomId, operations ] of this._pendingCinematicOperations)
        {
            if(!this.getRoomInstanceRenderingCanvas(roomId, 1)) continue;

            this._pendingCinematicOperations.delete(roomId);
            this.applyCinematicOperations(roomId, operations);
        }

        for(const camera of this._cinematicCameras.values()) camera.update(deltaTime);
    }

    public destroyRoom(roomId: number): void
    {
        this.removeRoomInstance(roomId);
    }

    public getRoomInstance(roomId: number): IRoomInstance
    {
        return (this._roomManager && this._roomManager.getRoomInstance(this.getRoomId(roomId))) || null;
    }

    public setFurnitureMetadata(roomId: number, entries: IFurnitureMetadataEntry[]): void
    {
        let items = this._furnitureMetadata.get(roomId);

        if(!items)
        {
            items = new Map();
            this._furnitureMetadata.set(roomId, items);
        }

        for(const entry of entries) items.set(entry.itemId, { allowStack: entry.allowStack, allowSit: entry.allowSit, allowLay: entry.allowLay, allowWalk: entry.allowWalk, dimensionsX: entry.dimensionsX, dimensionsY: entry.dimensionsY, teleportTargetId: entry.teleportTargetId });
    }

    public getFurnitureMetadata(roomId: number, itemId: number): IFurnitureMetadata
    {
        return this._furnitureMetadata.get(roomId)?.get(itemId) ?? null;
    }

    public removeRoomInstance(roomId: number): void
    {
        this._cinematicCameras.get(roomId)?.dispose();
        this._cinematicCameras.delete(roomId);
        this._cinematicControl.delete(roomId);
        this._pendingCinematicOperations.delete(roomId);
        this._furnitureMetadata?.delete(roomId);
        this._roomsWithInitializedObjects.delete(roomId);
        this._initializedRooms.delete(roomId);
        this._roomObjectEventHandler.setGameInputHandler(roomId, null);

        const instance = this.getRoomInstance(roomId);

        if(instance)
        {
            this._roomManager && this._roomManager.removeRoomInstance(this.getRoomId(roomId));
        }

        this.pruneBadgeImageListeners();

        const existing = this._roomInstanceDatas.get(roomId);

        if(existing)
        {
            this._roomInstanceDatas.delete(existing.roomId);

            existing.dispose();
        }

        for(const key of Array.from(this._areaHideHoleCounts.keys()))
        {
            if(key.startsWith(roomId + ':')) this._areaHideHoleCounts.delete(key);
        }

        CompanionEffects.focus = null;
        CompanionAssetLibrary.releaseUnused();

        GetEventDispatcher().dispatchEvent(new RoomEngineEvent(RoomEngineEvent.DISPOSED, roomId));
    }

    public createRoomInstance(roomId: number, roomMap: RoomMapData, initialCamera: IVector3D = null): void
    {
        let floorType = '111';
        let wallType = '201';
        let landscapeType = '1';

        if(!roomMap)
        {
            VoltLogger.warn('Room property messages');

            return;
        }

        const data = this._roomDatas.get(roomId);

        if(data)
        {
            this._roomDatas.delete(roomId);

            if(data.floorType) floorType = data.floorType;

            if(data.wallType) wallType = data.wallType;

            if(data.landscapeType) landscapeType = data.landscapeType;
        }

        const instance = this.setupRoomInstance(roomId, roomMap, floorType, wallType, landscapeType, this.getRoomInstanceModelName(roomId));

        if(!instance) return;

        if(initialCamera && [initialCamera.x, initialCamera.y, initialCamera.z].every(Number.isFinite))
        {
            instance.model.setValue(RoomVariableEnum.CAMERA_INIT_X, initialCamera.x);
            instance.model.setValue(RoomVariableEnum.CAMERA_INIT_Y, initialCamera.y);
            instance.model.setValue(RoomVariableEnum.CAMERA_INIT_Z, initialCamera.z);
        }

        this._roomAllowsDragging = true;

        GetEventDispatcher().dispatchEvent(new RoomEngineEvent(RoomEngineEvent.INITIALIZED, roomId));
    }

    private setupRoomInstance(roomId: number, roomMap: RoomMapData, floorType: string, wallType: string, landscapeType: string, worldType: string): IRoomInstance
    {
        if(!this._roomManager) return;

        const instance = this._roomManager.createRoomInstance(this.getRoomId(roomId));

        if(!instance) return null;

        const category = RoomObjectCategory.ROOM;

        const roomObject = instance.createRoomObjectAndInitalize(RoomEngine.ROOM_OBJECT_ID, RoomEngine.ROOM_OBJECT_TYPE, category) as IRoomObjectController;

        instance.model.setValue(RoomVariableEnum.ROOM_IS_PUBLIC, 0);
        instance.model.setValue(RoomVariableEnum.ROOM_Z_SCALE, 1);

        if(roomMap)
        {
            const dimensions = roomMap.dimensions;

            if(dimensions)
            {
                const minX = roomMap.dimensions.minX;
                const maxX = roomMap.dimensions.maxX;
                const minY = roomMap.dimensions.minY;
                const maxY = roomMap.dimensions.maxY;

                instance.model.setValue(RoomVariableEnum.ROOM_MIN_X, minX);
                instance.model.setValue(RoomVariableEnum.ROOM_MAX_X, maxX);
                instance.model.setValue(RoomVariableEnum.ROOM_MIN_Y, minY);
                instance.model.setValue(RoomVariableEnum.ROOM_MAX_Y, maxY);

                const seed = Math.trunc((minX * 423) + (maxX * 671) + (minY * 913) + (maxY * 7509));

                if(roomObject && roomObject.model) roomObject.model.setValue(RoomObjectVariable.ROOM_RANDOM_SEED, seed);
            }
        }

        const logic = (roomObject && roomObject.logic as RoomLogic) || null;

        if(logic)
        {
            logic.initialize(roomMap);

            if(floorType)
            {
                logic.processUpdateMessage(new ObjectRoomUpdateMessage(ObjectRoomUpdateMessage.ROOM_FLOOR_UPDATE, floorType));
                instance.model.setValue(RoomObjectVariable.ROOM_FLOOR_TYPE, floorType);
            }

            if(wallType)
            {
                logic.processUpdateMessage(new ObjectRoomUpdateMessage(ObjectRoomUpdateMessage.ROOM_WALL_UPDATE, wallType));
                instance.model.setValue(RoomObjectVariable.ROOM_WALL_TYPE, wallType);
            }

            if(landscapeType)
            {
                logic.processUpdateMessage(new ObjectRoomUpdateMessage(ObjectRoomUpdateMessage.ROOM_LANDSCAPE_UPDATE, landscapeType));
                instance.model.setValue(RoomObjectVariable.ROOM_LANDSCAPE_TYPE, landscapeType);
            }
        }

        if(roomMap && roomMap.doors.length)
        {
            let doorIndex = 0;

            while(doorIndex < roomMap.doors.length)
            {
                const door = roomMap.doors[doorIndex];

                if(door)
                {
                    const doorX = door.x;
                    const doorY = door.y;
                    const doorZ = door.z;
                    const doorDir = door.dir;
                    const maskType = ObjectRoomMaskUpdateMessage.DOOR;
                    const maskId = 'door_' + doorIndex;
                    const maskLocation = new Vector3d(doorX, doorY, doorZ);

                    logic.processUpdateMessage(new ObjectRoomMaskUpdateMessage(ObjectRoomMaskUpdateMessage.ADD_MASK, maskId, maskType, maskLocation, ObjectRoomMaskUpdateMessage.HOLE));

                    if((doorDir === 90) || (doorDir === 180))
                    {
                        if(doorDir === 90)
                        {
                            instance.model.setValue(RoomObjectVariable.ROOM_DOOR_X, (doorX - 0.5));
                            instance.model.setValue(RoomObjectVariable.ROOM_DOOR_Y, doorY);
                        }

                        if(doorDir === 180)
                        {
                            instance.model.setValue(RoomObjectVariable.ROOM_DOOR_X, doorX);
                            instance.model.setValue(RoomObjectVariable.ROOM_DOOR_Y, (doorY - 0.5));
                        }

                        instance.model.setValue(RoomObjectVariable.ROOM_DOOR_Z, doorZ);
                        instance.model.setValue(RoomObjectVariable.ROOM_DOOR_DIR, doorDir);
                    }
                }

                doorIndex++;
            }
        }

        instance.createRoomObjectAndInitalize(RoomEngine.CURSOR_OBJECT_ID, RoomEngine.CURSOR_OBJECT_TYPE, RoomObjectCategory.CURSOR);

        if(GetConfiguration().getValue('enable.avatar.arrow', false)) instance.createRoomObjectAndInitalize(RoomEngine.ARROW_OBJECT_ID, RoomEngine.ARROW_OBJECT_TYPE, RoomObjectCategory.CURSOR);

        return instance;
    }

    public getRoomInstanceDisplay(roomId: number, id: number, width: number, height: number, scale: number): Container
    {
        const instance = this.getRoomInstance(roomId);

        if(!instance) return null;

        let renderer = instance.renderer as IRoomRenderer;

        if(!renderer)
        {
            renderer = new RoomRenderer();

            if(!renderer) return null;
        }

        renderer.roomObjectVariableAccurateZ = RoomObjectVariable.OBJECT_ACCURATE_Z_VALUE;

        instance.setRenderer(renderer);

        const canvas = renderer.createCanvas(id, width, height, scale);

        if(!canvas) return null;

        canvas.setMouseListener(this._roomObjectEventHandler);

        if(canvas.geometry)
        {
            canvas.geometry.z_scale = instance.model.getValue(RoomVariableEnum.ROOM_Z_SCALE);

            const doorX = instance.model.getValue<number>(RoomObjectVariable.ROOM_DOOR_X);
            const doorY = instance.model.getValue<number>(RoomObjectVariable.ROOM_DOOR_Y);
            const doorZ = instance.model.getValue<number>(RoomObjectVariable.ROOM_DOOR_Z);
            const doorDirection = instance.model.getValue<number>(RoomObjectVariable.ROOM_DOOR_DIR);
            const vector = new Vector3d(doorX, doorY, doorZ);

            let direction: IVector3D = null;

            if(doorDirection === 90) direction = new Vector3d(-3000, 0, 0);

            if(doorDirection === 180) direction = new Vector3d(0, -3000, 0);

            canvas.geometry.setDisplacement(vector, direction);

            const displayObject = canvas.master;

            if(displayObject && !this.getRenderingCanvasOverlay(canvas))
            {
                const overlay = new Container();

                overlay.label = RoomEngine.OVERLAY;

                displayObject.addChild(overlay);
            }
        }

        return canvas.master;
    }

    public setRoomInstanceRenderingCanvasMask(roomId: number, canvasId: number, flag: boolean): void
    {
        const roomCanvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);

        if(roomCanvas) roomCanvas.setMask(flag);
    }

    public setRoomInstanceRenderingCanvasScale(roomId: number, canvasId: number, level: number, point: PointData = null, offsetPoint: PointData = null, isFlipForced: boolean = false, isAnimated: boolean = false): void
    {
        if(!GetConfiguration().getValue('room.zoom.enabled', true) && !this._cinematicControl.has(roomId)) return;

        // Discrete zoom levels are snapped; an animation frame passes its
        // fractional scale through untouched.
        if(!isAnimated && !isFlipForced) level = (((level) < 1) ? 0.5 : Math.floor(level));

        const roomCanvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);

        if(!roomCanvas) return;

        // A forced flip toggles the 180 degree flip and leaves the zoom scale alone.
        if(isFlipForced) roomCanvas.setFlip(!roomCanvas.isFlipped, point, offsetPoint);
        else roomCanvas.setScale(level, point, offsetPoint, false);

        this.syncRoomCameraLocationToCanvasOffset(roomId, roomCanvas);

        GetEventDispatcher().dispatchEvent(new RoomEngineEvent(RoomEngineEvent.ROOM_ZOOMED, roomId));
    }

    private normalizeScreenOffsetForScale(offset: number, size: number, scale: number): number
    {
        if((scale === 0) || (scale === 1)) return offset;

        const unscaledSize = (size / scale);
        const unscaledCenter = (unscaledSize / 2);

        return (unscaledCenter - ((unscaledCenter - offset) / scale));
    }

    private syncRoomCameraLocationToCanvasOffset(roomId: number, canvas: IRoomRenderingCanvas): void
    {
        // Offset scrolling is suspended while the room is flipped.
        if(!this.useOffsetScrolling || !canvas || (canvas.scale <= 0) || canvas.isFlipped) return;

        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData || !instanceData.roomCamera) return;

        instanceData.roomCamera.resetLocation(new Vector3d(
            -this.normalizeScreenOffsetForScale(canvas.screenOffsetX, canvas.width, canvas.scale),
            -this.normalizeScreenOffsetForScale(canvas.screenOffsetY, canvas.height, canvas.scale)));
    }

    public getRoomInstanceRenderingCanvas(roomId: number, canvasId: number = -1): IRoomRenderingCanvas
    {
        const instance = this.getRoomInstance(roomId);

        if(!instance) return null;

        const renderer = instance.renderer as IRoomRenderer;

        if(!renderer) return null;

        if(canvasId === -1) canvasId = this._activeRoomActiveCanvas;

        const canvas = renderer.getCanvas(canvasId);

        if(!canvas) return null;

        return canvas;
    }

    public getActiveRoomInstanceRenderingCanvas(): IRoomRenderingCanvas
    {
        return this.getRoomInstanceRenderingCanvas(this._activeRoomId, this._activeRoomActiveCanvas);
    }

    public getRoomInstanceRenderingCanvasOffset(roomId: number, canvasId: number = -1): Point
    {
        if(canvasId === -1) canvasId = this._activeRoomActiveCanvas;

        const renderingCanvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);

        if(!renderingCanvas) return null;

        return new Point(renderingCanvas.screenOffsetX, renderingCanvas.screenOffsetY);
    }

    public setRoomInstanceRenderingCanvasOffset(roomId: number, canvasId: number, point: Point): boolean
    {
        const renderingCanvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);

        if(!renderingCanvas || !point) return false;

        const x = ~~(point.x);
        const y = ~~(point.y);

        if((renderingCanvas.screenOffsetX === x) && (renderingCanvas.screenOffsetY === y)) return;

        GetEventDispatcher().dispatchEvent(new RoomDragEvent(roomId, -(renderingCanvas.screenOffsetX - x), -(renderingCanvas.screenOffsetY - y)));

        renderingCanvas.screenOffsetX = x;
        renderingCanvas.screenOffsetY = y;

        return true;
    }

    public getRoomInstanceRenderingCanvasScale(roomId: number = -1000, canvasId: number = -1): number
    {
        if(roomId === -1000) roomId = this._activeRoomId;

        if(canvasId === -1) canvasId = this._activeRoomActiveCanvas;

        const canvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);

        if(!canvas) return 1;

        return canvas.scale;
    }

    public getRoomInstanceRenderingCanvasIsFlipped(roomId: number = -1000, canvasId: number = -1): boolean
    {
        if(roomId === -1000) roomId = this._activeRoomId;

        if(canvasId === -1) canvasId = this._activeRoomActiveCanvas;

        const canvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);

        return !!(canvas && canvas.isFlipped);
    }

    // Signed display scale of a canvas: negative on both axes while flipped.
    private getCanvasTransformScale(canvas: IRoomRenderingCanvas): number
    {
        if(!canvas) return 1;

        return (canvas.isFlipped ? -canvas.scale : canvas.scale);
    }

    public initializeRoomInstanceRenderingCanvas(roomId: number, canvasId: number, width: number, height: number): void
    {
        const canvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);

        if(!canvas) return;

        canvas.initialize(width, height);
    }

    public getRoomInstanceGeometry(roomId: number, canvasId: number = -1): IRoomGeometry
    {
        const instance = this.getRoomInstance(roomId);

        if(!instance) return null;

        const renderer = instance.renderer as IRoomRenderer;

        if(!renderer) return null;

        if(canvasId === -1) canvasId = this._activeRoomActiveCanvas;

        const canvas = renderer.getCanvas(canvasId);

        if(!canvas) return null;

        return canvas.geometry;
    }

    public getRoomInstanceVariable<T>(roomId: number, key: string): T
    {
        const instance = this.getRoomInstance(roomId);

        if(!instance) return null;

        return ((instance.model && instance.model.getValue(key)) || null);
    }

    public updateRoomInstancePlaneVisibility(roomId: number, wallVisible: boolean, floorVisible: boolean = true): boolean
    {
        const object = this.getRoomOwnObject(roomId);

        if(!object) return false;

        object.processUpdateMessage(new ObjectRoomPlaneVisibilityUpdateMessage(ObjectRoomPlaneVisibilityUpdateMessage.WALL_VISIBILITY, wallVisible));
        object.processUpdateMessage(new ObjectRoomPlaneVisibilityUpdateMessage(ObjectRoomPlaneVisibilityUpdateMessage.FLOOR_VISIBILITY, floorVisible));

        return true;
    }

    public updateRoomInstancePlaneThickness(roomId: number, wallThickness: number, floorThickness: number): boolean
    {
        const object = this.getRoomOwnObject(roomId);

        if(!object) return false;

        object.processUpdateMessage(new ObjectRoomPlanePropertyUpdateMessage(ObjectRoomPlanePropertyUpdateMessage.WALL_THICKNESS, wallThickness));
        object.processUpdateMessage(new ObjectRoomPlanePropertyUpdateMessage(ObjectRoomPlanePropertyUpdateMessage.FLOOR_THICKNESS, floorThickness));

        return true;
    }

    public updateRoomInstancePlaneType(roomId: number, floorType: string = null, wallType: string = null, landscapeType: string = null, skipModelUpdate: boolean = false): boolean
    {
        const roomObject = this.getRoomOwnObject(roomId);
        const roomInstance = this.getRoomInstance(roomId);

        if(!roomObject)
        {
            let roomData = this._roomDatas.get(roomId);

            if(!roomData)
            {
                roomData = new RoomData(roomId, null);

                this._roomDatas.set(roomId, roomData);
            }

            if(floorType) roomData.floorType = floorType;

            if(wallType) roomData.wallType = wallType;

            if(landscapeType) roomData.landscapeType = landscapeType;

            return true;
        }

        if(floorType)
        {
            if(roomInstance && !skipModelUpdate) roomInstance.model.setValue(RoomObjectVariable.ROOM_FLOOR_TYPE, floorType);

            roomObject.processUpdateMessage(new ObjectRoomUpdateMessage(ObjectRoomUpdateMessage.ROOM_FLOOR_UPDATE, floorType));
        }

        if(wallType)
        {
            if(roomInstance && !skipModelUpdate) roomInstance.model.setValue(RoomObjectVariable.ROOM_WALL_TYPE, wallType);

            roomObject.processUpdateMessage(new ObjectRoomUpdateMessage(ObjectRoomUpdateMessage.ROOM_WALL_UPDATE, wallType));
        }

        if(landscapeType)
        {
            if(roomInstance && !skipModelUpdate) roomInstance.model.setValue(RoomObjectVariable.ROOM_LANDSCAPE_TYPE, landscapeType);

            roomObject.processUpdateMessage(new ObjectRoomUpdateMessage(ObjectRoomUpdateMessage.ROOM_LANDSCAPE_UPDATE, landscapeType));
        }

        return true;
    }

    public updateAreaHide(roomId: number, furniId: number, on: boolean, rootX: number, rootY: number, width: number, length: number, invert: boolean): boolean
    {
        const roomObject = this.getRoomOwnObject(roomId);

        if(!roomObject || !roomObject.logic) return false;

        GetEventDispatcher().dispatchEvent(new RoomEngineAreaHideStateEvent(roomId, furniId, RoomObjectCategory.FLOOR, on));

        this.removeAreaHideFloorHoles(roomObject, roomId, furniId);

        if(on)
        {
            const rectangles = this.getAreaHideHoleRectangles(roomObject, rootX, rootY, width, length, invert);

            for(let index = 0; index < rectangles.length; index++)
            {
                const rectangle = rectangles[index];

                roomObject.logic.processUpdateMessage(new ObjectRoomFloorHoleUpdateMessage(ObjectRoomFloorHoleUpdateMessage.ADD, this.getAreaHideHoleId(furniId, index), rectangle.x, rectangle.y, rectangle.width, rectangle.length, false));
            }

            this._areaHideHoleCounts.set(this.getAreaHideHoleKey(roomId, furniId), rectangles.length);
        }
        else
        {
            this._areaHideHoleCounts.delete(this.getAreaHideHoleKey(roomId, furniId));
        }

        return true;
    }

    private removeAreaHideFloorHoles(roomObject: IRoomObjectController, roomId: number, furniId: number): void
    {
        if(!roomObject?.logic) return;

        roomObject.logic.processUpdateMessage(new ObjectRoomFloorHoleUpdateMessage(ObjectRoomFloorHoleUpdateMessage.REMOVE, furniId));

        const count = this._areaHideHoleCounts.get(this.getAreaHideHoleKey(roomId, furniId)) ?? 0;

        for(let index = 0; index < Math.max(count, 4); index++)
        {
            roomObject.logic.processUpdateMessage(new ObjectRoomFloorHoleUpdateMessage(ObjectRoomFloorHoleUpdateMessage.REMOVE, this.getAreaHideHoleId(furniId, index)));
        }
    }

    private getAreaHideHoleKey(roomId: number, furniId: number): string
    {
        return roomId + ':' + furniId;
    }

    private getAreaHideHoleId(furniId: number, index: number): number
    {
        return -((furniId * 10000) + index + 1);
    }

    private getAreaHideHoleRectangles(roomObject: IRoomObjectController, rootX: number, rootY: number, width: number, length: number, invert: boolean): { x: number, y: number, width: number, length: number }[]
    {
        const rectangles: { x: number, y: number, width: number, length: number }[] = [];

        if(width <= 0 || length <= 0) return rectangles;

        const roomMap = roomObject?.model?.getValue<RoomMapData>(RoomObjectVariable.ROOM_MAP_DATA);
        const tileMap = roomMap?.tileMap;

        if(!tileMap?.length) return rectangles;

        const areaMinX = rootX;
        const areaMinY = rootY;
        const areaMaxX = (rootX + width);
        const areaMaxY = (rootY + length);
        const pushRectangle = (x: number, y: number, rectWidth: number) =>
        {
            if(rectWidth <= 0) return;

            rectangles.push({ x, y, width: rectWidth, length: 1 });
        };

        for(let y = 0; y < tileMap.length; y++)
        {
            const row = tileMap[y];

            if(!row?.length) continue;

            let segmentStart = -1;

            for(let x = 0; x <= row.length; x++)
            {
                const tileHeight = (x < row.length) ? row[x]?.height : Number.NEGATIVE_INFINITY;
                const validTile = (tileHeight >= 0);
                const inSelection = (x >= areaMinX) && (x < areaMaxX) && (y >= areaMinY) && (y < areaMaxY);
                const shouldHide = validTile && (invert ? !inSelection : inSelection);

                if(shouldHide)
                {
                    if(segmentStart === -1) segmentStart = x;

                    continue;
                }

                if(segmentStart !== -1)
                {
                    pushRectangle(segmentStart, y, (x - segmentStart));
                    segmentStart = -1;
                }
            }
        }

        return rectangles;
    }

    public updateObjectRoomColor(roomId: number, color: number, light: number, backgroundOnly: boolean): boolean
    {
        const roomObject = this.getRoomOwnObject(roomId);

        if(!roomObject || !roomObject.logic) return false;

        const event = new ObjectRoomColorUpdateMessage(ObjectRoomColorUpdateMessage.BACKGROUND_COLOR, color, light, backgroundOnly);

        roomObject.logic.processUpdateMessage(event);

        GetEventDispatcher().dispatchEvent(new RoomBackgroundColorEvent(roomId, color, light, backgroundOnly));

        return true;
    }

    public addRoomInstanceFloorHole(roomId: number, objectId: number): void
    {
        if(objectId < 0) return;

        const roomOwnObject = this.getRoomOwnObject(roomId);
        const roomObject = this.getRoomObjectFloor(roomId, objectId);

        if(roomOwnObject && roomOwnObject.logic && roomObject && roomObject.model)
        {
            const location = roomObject.getLocation();
            const sizeX = roomObject.model.getValue<number>(RoomObjectVariable.FURNITURE_SIZE_X);
            const sizeY = roomObject.model.getValue<number>(RoomObjectVariable.FURNITURE_SIZE_Y);

            roomOwnObject.processUpdateMessage(new ObjectRoomFloorHoleUpdateMessage(ObjectRoomFloorHoleUpdateMessage.ADD, objectId, location.x, location.y, sizeX, sizeY));
        }
    }

    public removeRoomInstanceFloorHole(roomId: number, objectId: number): void
    {
        if(objectId < 0) return;

        const roomOwnObject = this.getRoomOwnObject(roomId);

        if(roomOwnObject)
        {
            roomOwnObject.processUpdateMessage(new ObjectRoomFloorHoleUpdateMessage(ObjectRoomFloorHoleUpdateMessage.REMOVE, objectId));
        }
    }

    public setRoomEngineGameMode(roomId: number, isPlaying: boolean): void
    {
        const roomInstance = this.getRoomInstance(roomId);

        if(!roomInstance) return;

        const mode = isPlaying ? 1 : 0;

        roomInstance.model.setValue(RoomVariableEnum.IS_PLAYING_GAME, mode);

        if(mode === 0)
        {
            GetEventDispatcher().dispatchEvent(new RoomEngineEvent(RoomEngineEvent.NORMAL_MODE, roomId));
        }
        else
        {
            GetEventDispatcher().dispatchEvent(new RoomEngineEvent(RoomEngineEvent.GAME_MODE, roomId));
        }
    }

    public setPlaneRenderMode(direct: boolean): void
    {
        // Direct planes use GLSL ES 3.0. Keep the bake on WebGL1 or other backends.
        RoomPlane.DIRECT_DRAW = direct && (GetRenderer() as WebGLRenderer)?.context?.webGLVersion === 2;

        if(!this._roomManager) return;

        for(const instance of this._roomManager.rooms.values())
        {
            for(const object of instance.getRoomObjectsForCategory(RoomObjectCategory.ROOM))
            {
                const visualization = object?.visualization;

                if(visualization instanceof RoomVisualization) visualization.rebuildPlanes();
            }
        }
    }

    public isRoomIdPlayingGame(roomId: number): boolean
    {
        const roomInstance = this.getRoomInstance(roomId);

        if(!roomInstance) return false;

        return (roomInstance.model.getValue<number>(RoomVariableEnum.IS_PLAYING_GAME) > 0);
    }

    public isPlayingGame(): boolean
    {
        return this.isRoomIdPlayingGame(this._activeRoomId);
    }

    /** AIR `setFreeFurniMovementsMode`: ConfigurationItemStates lets anyone in the room move furni. */
    public setFreeFurniMovementsMode(roomId: number, enabled: boolean): void
    {
        const roomInstance = this.getRoomInstance(roomId);

        if(!roomInstance) return;

        roomInstance.model.setValue(RoomVariableEnum.FREE_FURNI_MOVEMENTS_MODE, (enabled ? 1 : 0));
    }

    public get activeRoomHasFreeFurniMovementsMode(): boolean
    {
        const roomInstance = this.getRoomInstance(this._activeRoomId);

        if(!roomInstance) return false;

        return (roomInstance.model.getValue<number>(RoomVariableEnum.FREE_FURNI_MOVEMENTS_MODE) > 0);
    }

    /** AIR `setChooserDisabled`: ConfigurationItemStates hides the `:chooser` user list from non-controllers. */
    public setChooserDisabled(roomId: number, disabled: boolean): void
    {
        const roomInstance = this.getRoomInstance(roomId);

        if(!roomInstance) return;

        roomInstance.model.setValue(RoomVariableEnum.CHOOSER_DISABLED, (disabled ? 1 : 0));
    }

    public get activeRoomHasChooserDisabled(): boolean
    {
        const roomInstance = this.getRoomInstance(this._activeRoomId);

        if(!roomInstance) return false;

        return (roomInstance.model.getValue<number>(RoomVariableEnum.CHOOSER_DISABLED) > 0);
    }

    /** ConfigurationItemStates `cameraDisabled`: the photo camera is blocked in the room; the Wired camera is not. */
    public setCameraDisabled(roomId: number, disabled: boolean): void
    {
        const roomInstance = this.getRoomInstance(roomId);

        if(!roomInstance) return;

        roomInstance.model.setValue(RoomVariableEnum.CAMERA_DISABLED, (disabled ? 1 : 0));
    }

    /** The colour drawn behind the room, shown through the blur of the Wired camera. */
    public setRoomBackgroundColor(roomId: number, color: number): void
    {
        this.getRoomInstance(roomId)?.model.setValue(RoomVariableEnum.BACKGROUND_COLOR, color);
    }

    public get activeRoomHasCameraDisabled(): boolean
    {
        const roomInstance = this.getRoomInstance(this._activeRoomId);

        if(!roomInstance) return false;

        return (roomInstance.model.getValue<number>(RoomVariableEnum.CAMERA_DISABLED) > 0);
    }

    /** AIR `setHanditemControlBlocked`: ConfigurationItemStates hides the pass and drop hand item buttons. */
    public setHanditemControlBlocked(roomId: number, blocked: boolean): void
    {
        const roomInstance = this.getRoomInstance(roomId);

        if(!roomInstance) return;

        roomInstance.model.setValue(RoomVariableEnum.HANDITEM_CONTROL_BLOCKED, (blocked ? 1 : 0));
    }

    public get activeRoomHasHanditemControlBlocked(): boolean
    {
        const roomInstance = this.getRoomInstance(this._activeRoomId);

        if(!roomInstance) return false;

        return (roomInstance.model.getValue<number>(RoomVariableEnum.HANDITEM_CONTROL_BLOCKED) > 0);
    }

    /** AIR `setInvisibleFurni`: ConfigurationItemStates hides the sprite layers tagged `invisible` on every floor and wall object. */
    public setInvisibleFurni(roomId: number, enabled: boolean): void
    {
        const roomInstance = this.getRoomInstance(roomId);

        if(!roomInstance) return;

        roomInstance.model.setValue(RoomVariableEnum.INVISIBLE_FURNI, (enabled ? 1 : 0));

        for(const category of [ RoomObjectCategory.FLOOR, RoomObjectCategory.WALL ])
        {
            for(const roomObject of roomInstance.getRoomObjectsForCategory(category))
            {
                roomObject?.model?.setValue(RoomObjectVariable.FURNITURE_INVISIBLE_LAYER, (enabled ? 1 : 0));
            }
        }
    }

    public get activeRoomHasInvisibleFurni(): boolean
    {
        const roomInstance = this.getRoomInstance(this._activeRoomId);

        if(!roomInstance) return false;

        return (roomInstance.model.getValue<number>(RoomVariableEnum.INVISIBLE_FURNI) > 0);
    }

    public update(ticker: Ticker): void
    {
        if(!this._roomManager) return;

        const time = ticker.lastTime;
        const update = false;

        RoomEnterEffect.turnVisualizationOn();

        this.processPendingFurniture();

        GetTexturePool().flushReleased();

        this.updateCinematicCameras(ticker.deltaMS);

        this._roomManager.update(time, update);

        for(const camera of this._cinematicCameras.values()) camera.render();

        this.reportInitializedRooms();

        if(this._pendingRoomCamera)
        {
            const { roomId, canvasId } = this._pendingRoomCamera;

            this._pendingRoomCamera = null;
            this.initializeRoomCamera(roomId, canvasId, false);
        }

        this.updateRoomCameras(time);

        // Avatars that changed this frame draw into their atlas cells before the stage renders.
        GetAvatarRenderManager().flushCompositions();

        if(this._mouseCursorUpdate) this.setPointer();

        RoomEnterEffect.turnVisualizationOff();
    }

    private setPointer(): void
    {
        this._mouseCursorUpdate = false;

        const instanceData = this.getRoomInstanceData(this._activeRoomId);

        if(instanceData && instanceData.hasButtonMouseCursorOwners())
        {
            document.body.style.cursor = 'pointer';
        }
        else
        {
            document.body.style.cursor = 'auto';
        }
    }

    private processPendingFurniture(): void
    {
        if(this._skipFurnitureCreationForNextFrame)
        {
            this._skipFurnitureCreationForNextFrame = false;

            return;
        }

        const startTime = new Date().valueOf();
        const furniturePerTick = 5;

        for(const instanceData of this._roomInstanceDatas.values())
        {
            if(!instanceData) continue;

            // AIR class_56: a game room adds all of its furniture at once, without the per-frame budget.
            const hasTickLimit = !this._roomObjectEventHandler.getGameInputHandler(instanceData.roomId);

            let pendingData: RoomFurnitureData = null;
            let totalFurnitureAdded = 0;
            let furnitureAdded = false;

            while((pendingData = instanceData.getNextPendingFurnitureFloor()))
            {
                furnitureAdded = this.addObjectFurnitureFromData(instanceData.roomId, pendingData.id, pendingData);

                if(hasTickLimit)
                {
                    if(!(++totalFurnitureAdded % furniturePerTick))
                    {
                        const time = new Date().valueOf();

                        if((time - startTime) >= 40)
                        {
                            this._skipFurnitureCreationForNextFrame = true;

                            break;
                        }
                    }
                }
            }

            while(!this._skipFurnitureCreationForNextFrame && (pendingData = instanceData.getNextPendingFurnitureWall()))
            {
                furnitureAdded = this.addObjectWallItemFromData(instanceData.roomId, pendingData.id, pendingData);

                if(hasTickLimit)
                {
                    if(!(++totalFurnitureAdded % furniturePerTick))
                    {
                        const time = new Date().valueOf();

                        if((time - startTime) >= 40)
                        {
                            this._skipFurnitureCreationForNextFrame = true;

                            break;
                        }
                    }
                }
            }

            if(furnitureAdded) this._roomsWithInitializedObjects.add(instanceData.roomId);

            if(this._skipFurnitureCreationForNextFrame) return;
        }
    }

    private addObjectFurnitureFromData(roomId: number, id: number, data: RoomFurnitureData): boolean
    {
        if(!data)
        {
            const instanceData = this.getRoomInstanceData(roomId);

            if(instanceData) data = instanceData.getPendingFurnitureFloor(id);

            if(!data) return false;
        }

        let type = data.type;
        let didLoad = false;

        if(!type)
        {
            type = this.getFurnitureFloorName(data.typeId);
            didLoad = true;

        }

        const object = this.createRoomObjectFloor(roomId, id, type);

        if(!object) return false;

        const model = object.model;

        if(model)
        {
            model.setValue(RoomObjectVariable.FURNITURE_COLOR, this.getFurnitureFloorColorIndex(data.typeId));
            model.setValue(RoomObjectVariable.FURNITURE_TYPE_ID, data.typeId);
            model.setValue(RoomObjectVariable.FURNITURE_AD_URL, this.getRoomObjectAdUrl(data.type));
            model.setValue(RoomObjectVariable.FURNITURE_REAL_ROOM_OBJECT, (data.realRoomObject ? 1 : 0));
            model.setValue(RoomObjectVariable.FURNITURE_EXPIRY_TIME, data.expiryTime);
            model.setValue(RoomObjectVariable.FURNITURE_EXPIRTY_TIMESTAMP, GetTickerTime());
            model.setValue(RoomObjectVariable.FURNITURE_USAGE_POLICY, data.usagePolicy);
            model.setValue(RoomObjectVariable.FURNITURE_OWNER_ID, data.ownerId);
            model.setValue(RoomObjectVariable.FURNITURE_OWNER_NAME, data.ownerName);
        }

        if(!this.updateRoomObjectFloor(roomId, id, data.location, data.direction, data.state, data.data, data.extra)) return false;

        if(data.sizeZ >= 0)
        {
            if(!this.updateRoomObjectFloorHeight(roomId, id, data.sizeZ)) return false;
        }

        if(GetEventDispatcher()) GetEventDispatcher().dispatchEvent(new RoomEngineObjectEvent(RoomEngineObjectEvent.ADDED, roomId, id, RoomObjectCategory.FLOOR));

        const selectedRoomObjectData = this.getPlacedRoomObjectData(roomId);

        if(selectedRoomObjectData && (selectedRoomObjectData.id === id) && (selectedRoomObjectData.category === RoomObjectCategory.FLOOR))
        {
            this.selectRoomObject(roomId, id, RoomObjectCategory.FLOOR);
        }

        if(object.isReady && data.synchronized) this.addObjectToTileMap(roomId, object);

        return true;
    }

    private addObjectWallItemFromData(roomId: number, id: number, data: RoomFurnitureData): boolean
    {
        if(!data)
        {
            const instanceData = this.getRoomInstanceData(roomId);

            if(instanceData) data = instanceData.getPendingFurnitureWall(id);

            if(!data) return false;
        }

        let extra = '';

        if(data.data) extra = data.data.getLegacyString();

        let type = this.getFurnitureWallName(data.typeId, extra);

        if(!type) type = '';

        const object = this.createRoomObjectWall(roomId, id, type);

        if(!object) return false;

        const model = object.model;

        if(model)
        {
            model.setValue(RoomObjectVariable.FURNITURE_COLOR, this.getFurnitureWallColorIndex(data.typeId));
            model.setValue(RoomObjectVariable.FURNITURE_TYPE_ID, data.typeId);
            model.setValue(RoomObjectVariable.FURNITURE_IS_WALL_ITEM, 1);
            model.setValue(RoomObjectVariable.FURNITURE_AD_URL, this.getRoomObjectAdUrl(data.type));
            model.setValue(RoomObjectVariable.FURNITURE_REAL_ROOM_OBJECT, (data.realRoomObject ? 1 : 0));
            model.setValue(RoomObjectVariable.OBJECT_ACCURATE_Z_VALUE, 1);
            model.setValue(RoomObjectVariable.FURNITURE_EXPIRY_TIME, data.expiryTime);
            model.setValue(RoomObjectVariable.FURNITURE_EXPIRTY_TIMESTAMP, GetTickerTime());
            model.setValue(RoomObjectVariable.FURNITURE_USAGE_POLICY, data.usagePolicy);
            model.setValue(RoomObjectVariable.FURNITURE_OWNER_ID, data.ownerId);
            model.setValue(RoomObjectVariable.FURNITURE_OWNER_NAME, data.ownerName);
        }

        if(!this.updateRoomObjectWall(roomId, id, data.location, data.direction, data.state, extra)) return false;

        if(GetEventDispatcher()) GetEventDispatcher().dispatchEvent(new RoomEngineObjectEvent(RoomEngineObjectEvent.ADDED, roomId, id, RoomObjectCategory.WALL));

        const selectedRoomObjectData = this.getPlacedRoomObjectData(roomId);

        if(selectedRoomObjectData && (Math.abs(selectedRoomObjectData.id) === id) && (selectedRoomObjectData.category === RoomObjectCategory.WALL))
        {
            this.selectRoomObject(roomId, id, RoomObjectCategory.WALL);
        }

        return true;
    }

    public setRoomSessionOwnUser(roomId: number, objectId: number): void
    {
        const session = this._roomSessionManager.getSession(roomId);

        if(session)
        {
            session.setOwnRoomIndex(objectId);
        }

        const camera = this.getRoomCamera(roomId);

        if(camera)
        {
            camera.targetId = objectId;
            camera.targetCategory = RoomObjectCategory.UNIT;

            camera.activateFollowing(this.cameraFollowDuration);
        }
    }

    private get cameraFollowDuration(): number
    {
        return GetConfiguration().getValue<boolean>('room.camera.follow_user', true) ? 1000 : 0;
    }

    private get trackAvatarMovement(): boolean
    {
        return GetConfiguration().getValue<boolean>('room.camera.track_movement', false);
    }

    private updateTouchRoomCamera(roomId: number, camera: RoomCamera, location: IVector3D): void
    {
        const canvas = this.getRoomInstanceRenderingCanvas(roomId, 1);

        if(!canvas?.geometry || canvas.isFlipped) return;

        const width = canvas.width / canvas.scale;
        const height = canvas.height / canvas.scale;
        const changed = !Vector3d.isEqual(camera.targetObjectLoc, location)
            || camera.screenWd !== width || camera.screenHt !== height || camera.scale !== canvas.scale;

        camera.targetObjectLoc = location;
        camera.screenWd = width;
        camera.screenHt = height;
        camera.scale = canvas.scale;

        if(!changed || this._activeRoomIsDragged || this._sessionDataManager.isCameraFollowDisabled || !this.cameraFollowDuration) return;

        const point = this.getRoomObjectScreenLocation(roomId, camera.targetId, camera.targetCategory, 1);
        const bounds = this.getCanvasBoundingRectangle(1);

        if(!point || !bounds || bounds.width <= 1 || bounds.height <= 1) return;

        // The avatar already moves between tiles each frame. Track its feet, leaving room for its head.
        const desiredX = width / 2 - point.x;
        const desiredY = Math.min(height * 0.7, height / 2 + canvas.geometry.scale * canvas.scale / 2) - point.y;
        const dx = bounds.width <= width ? (width - bounds.width) / 2 - bounds.x : desiredX;
        const dy = bounds.height <= height ? (height - bounds.height) / 2 - bounds.y : desiredY;
        const x = Math.max(width * 0.15 - point.x, Math.min(width * 0.85 - point.x, dx));
        const y = Math.max(Math.min(height * 0.65, canvas.geometry.scale * canvas.scale * 1.6) - point.y,
            Math.min(height * 0.8 - point.y, dy));

        const offset = new Point(Math.round(canvas.screenOffsetX + x), Math.round(canvas.screenOffsetY + y));

        this.setRoomInstanceRenderingCanvasOffset(roomId, 1, offset);
        camera.resetLocation(new Vector3d(-offset.x, -offset.y));
    }

    private updateRoomCameras(time: number): void
    {
        for(const instanceData of this._roomInstanceDatas.values())
        {
            if(!instanceData) continue;

            const camera = instanceData.roomCamera;

            if(!camera || this._cinematicControl.has(instanceData.roomId)) continue;

            let location: IVector3D = null;

            const object = this.getRoomObject(instanceData.roomId, camera.targetId, camera.targetCategory);

            if(object) location = object.getLocation();

            if(!location) continue;

            if(this.trackAvatarMovement)
            {
                if(instanceData.roomId === this._activeRoomId) this.updateTouchRoomCamera(instanceData.roomId, camera, location);
            }
            else if((instanceData.roomId !== this._activeRoomId) || !this._activeRoomIsDragged)
            {
                this.updateRoomCamera(instanceData.roomId, 1, location, time);
            }
        }

        if(this._activeRoomWasDragged)
        {
            const renderingCanvas = this.getRoomInstanceRenderingCanvas(this._activeRoomId, 1);

            if(renderingCanvas) this.setRoomInstanceRenderingCanvasOffset(this._activeRoomId, 1, new Point((renderingCanvas.screenOffsetX + this._activeRoomDragX), (renderingCanvas.screenOffsetY + this._activeRoomDragY)));

            this._activeRoomDragX = 0;
            this._activeRoomDragY = 0;
        }
    }

    public initializeRoomCamera(roomId: number, canvasId: number, renderFirst: boolean = true): void
    {
        if(roomId !== this._activeRoomId) return;

        const canvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);
        const instance = this.getRoomInstance(roomId);

        if(!canvas?.geometry || !instance || this._initializedCameraCanvases.has(canvas)) return;

        const x = instance.model.getValue<number>(RoomVariableEnum.CAMERA_INIT_X);
        const y = instance.model.getValue<number>(RoomVariableEnum.CAMERA_INIT_Y);
        const z = instance.model.getValue<number>(RoomVariableEnum.CAMERA_INIT_Z);

        if(![x, y, z].every(Number.isFinite)) return;

        // Render once before applying the native room's initial camera target.
        this._initializedCameraCanvases.add(canvas);

        if(renderFirst) this.update(Ticker.shared);

        if(roomId !== this._activeRoomId || this.getRoomInstance(roomId) !== instance
            || this.getRoomInstanceRenderingCanvas(roomId, canvasId) !== canvas) return;

        // The camera needs the room's drawn size. A render that came too soon to build the
        // planes leaves it empty, and the camera would park the room off screen for good.
        const bounds = this.getCanvasBoundingRectangle(canvasId);

        if(!bounds || (bounds.width <= 1) || (bounds.height <= 1))
        {
            this._initializedCameraCanvases.delete(canvas);
            this._pendingRoomCamera = { roomId, canvasId };

            return;
        }

        this.updateRoomCamera(roomId, canvasId, new Vector3d(x, y, z), 1);
    }

    private updateRoomCamera(roomId: number, canvasId: number, objectLocation: IVector3D, time: number): void
    {
        const renderingCanvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);
        const instanceData = this.getRoomInstanceData(roomId);

        // The camera never follows while the room is flipped.
        if(!renderingCanvas || !instanceData || (renderingCanvas.scale !== 1) || renderingCanvas.isFlipped) return;

        const roomGeometry = (renderingCanvas.geometry as RoomGeometry);
        const roomCamera = instanceData.roomCamera;
        const roomInstance = this.getRoomInstance(roomId);

        if(!roomGeometry || !roomCamera || !roomInstance) return;

        const canvasRectangle = this.getRoomCanvasRectangle(roomId, canvasId);

        if(!canvasRectangle) return;

        let targetZ = (Math.floor(objectLocation.z) + 1);
        const width = Math.round(canvasRectangle.width);
        const height = Math.round(canvasRectangle.height);
        const bounds = this.getCanvasBoundingRectangle(canvasId);

        if(bounds && ((bounds.right < 0) || (bounds.bottom < 0) || (bounds.left >= width) || (bounds.top >= height)))
        {
            roomCamera.reset();
        }

        if((roomCamera.screenWd !== width) || (roomCamera.screenHt !== height) || (roomCamera.scale !== roomGeometry.scale) || (roomCamera.geometryUpdateId !== roomGeometry.updateId) || !Vector3d.isEqual(objectLocation, roomCamera.targetObjectLoc) || roomCamera.isMoving)
        {
            roomCamera.targetObjectLoc = objectLocation;

            const targetLocation = new Vector3d();

            targetLocation.assign(objectLocation);

            targetLocation.x = Math.round(targetLocation.x);
            targetLocation.y = Math.round(targetLocation.y);

            const roomMinX = (roomInstance.model.getValue<number>(RoomVariableEnum.ROOM_MIN_X) - 0.5);
            const roomMinY = (roomInstance.model.getValue<number>(RoomVariableEnum.ROOM_MIN_Y) - 0.5);
            const roomMaxX = (roomInstance.model.getValue<number>(RoomVariableEnum.ROOM_MAX_X) + 0.5);
            const roomMaxY = (roomInstance.model.getValue<number>(RoomVariableEnum.ROOM_MAX_Y) + 0.5);
            const roomCenterX = Math.round(((roomMinX + roomMaxX) / 2));
            const roomCenterY = Math.round(((roomMinY + roomMaxY) / 2));
            const roomCenterZ = 2;
            let offsetPoint = new Point((targetLocation.x - roomCenterX), (targetLocation.y - roomCenterY));
            const scaleX = (roomGeometry.scale / Math.sqrt(2));
            const scaleY = (scaleX / 2);
            const rotationMatrix = new Matrix();
            rotationMatrix.rotate(((-(roomGeometry.direction.x + 90) / 180) * Math.PI));
            offsetPoint = rotationMatrix.apply(offsetPoint);
            offsetPoint.y = (offsetPoint.y * (scaleY / scaleX));
            const halfCanvasWidthInTiles = (((canvasRectangle.width / 2) / scaleX) - 1);
            const halfCanvasHeightInTiles = (((canvasRectangle.height / 2) / scaleY) - 1);

            let boundLeft = 0;
            let boundTop = 0;
            let boundRight = 0;
            let boundBottom = 0;
            let screenPoint = roomGeometry.getScreenPoint(new Vector3d(roomCenterX, roomCenterY, roomCenterZ));

            if(!screenPoint) return;

            screenPoint.x = (screenPoint.x + Math.round((canvasRectangle.width / 2)));
            screenPoint.y = (screenPoint.y + Math.round((canvasRectangle.height / 2)));

            if(bounds)
            {
                bounds.x += -(renderingCanvas.screenOffsetX);
                bounds.y += -(renderingCanvas.screenOffsetY);

                if(((bounds.width > 1) && (bounds.height > 1)))
                {
                    boundLeft = (((bounds.left - screenPoint.x) - (roomGeometry.scale * 0.25)) / scaleX);
                    boundRight = (((bounds.right - screenPoint.x) + (roomGeometry.scale * 0.25)) / scaleX);
                    boundTop = (((bounds.top - screenPoint.y) - (roomGeometry.scale * 0.5)) / scaleY);
                    boundBottom = (((bounds.bottom - screenPoint.y) + (roomGeometry.scale * 0.5)) / scaleY);
                }
                else
                {
                    roomGeometry.adjustLocation(new Vector3d(-30, -30), 25);

                    return;
                }
            }
            else
            {
                roomGeometry.adjustLocation(new Vector3d(0, 0), 25);

                return;
            }

            let limitedX = false;
            let limitedY = false;
            let centeredX = false;
            let centeredY = false;
            const boundsWidth = Math.round(((boundRight - boundLeft) * scaleX));

            if(boundsWidth < canvasRectangle.width)
            {
                targetZ = 2;
                offsetPoint.x = ((boundRight + boundLeft) / 2);
                centeredX = true;
            }
            else
            {
                if(offsetPoint.x > (boundRight - halfCanvasWidthInTiles))
                {
                    offsetPoint.x = (boundRight - halfCanvasWidthInTiles);
                    limitedX = true;
                }
                if(offsetPoint.x < (boundLeft + halfCanvasWidthInTiles))
                {
                    offsetPoint.x = (boundLeft + halfCanvasWidthInTiles);
                    limitedX = true;
                }
            }
            const boundsHeight = Math.round(((boundBottom - boundTop) * scaleY));
            if(boundsHeight < canvasRectangle.height)
            {
                targetZ = 2;
                offsetPoint.y = ((boundBottom + boundTop) / 2);
                centeredY = true;
            }
            else
            {
                if(offsetPoint.y > (boundBottom - halfCanvasHeightInTiles))
                {
                    offsetPoint.y = (boundBottom - halfCanvasHeightInTiles);
                    limitedY = true;
                }
                if(offsetPoint.y < (boundTop + halfCanvasHeightInTiles))
                {
                    offsetPoint.y = (boundTop + halfCanvasHeightInTiles);
                    limitedY = true;
                }
                if(limitedY)
                {
                    offsetPoint.y = (offsetPoint.y / (scaleY / scaleX));
                }
            }
            rotationMatrix.invert();
            offsetPoint = rotationMatrix.apply(offsetPoint);
            offsetPoint.x = (offsetPoint.x + roomCenterX);
            offsetPoint.y = (offsetPoint.y + roomCenterY);
            let marginTopFraction = 0.35;
            let marginBottomFraction = 0.2;
            let marginXFraction = 0.2;
            const minWidth = 10;
            const minHeight = 10;
            if((marginXFraction * width) > 100)
            {
                marginXFraction = (100 / width);
            }
            if((marginTopFraction * height) > 150)
            {
                marginTopFraction = (150 / height);
            }
            if((marginBottomFraction * height) > 150)
            {
                marginBottomFraction = (150 / height);
            }
            if((((roomCamera.limitedLocationX) && (roomCamera.screenWd == width)) && (roomCamera.screenHt == height)))
            {
                marginXFraction = 0;
            }
            if((((roomCamera.limitedLocationY) && (roomCamera.screenWd == width)) && (roomCamera.screenHt == height)))
            {
                marginTopFraction = 0;
                marginBottomFraction = 0;
            }

            canvasRectangle.width = (canvasRectangle.width * (1 - (marginXFraction * 2)));
            canvasRectangle.height = (canvasRectangle.height * (1 - (marginTopFraction + marginBottomFraction)));

            if(canvasRectangle.width < minWidth)
            {
                canvasRectangle.width = minWidth;
            }

            if(canvasRectangle.height < minHeight)
            {
                canvasRectangle.height = minHeight;
            }

            if((marginTopFraction + marginBottomFraction) > 0)
            {
                canvasRectangle.x += (-(canvasRectangle.width) / 2);
                canvasRectangle.y += (-(canvasRectangle.height) * (marginBottomFraction / (marginTopFraction + marginBottomFraction)));
            }
            else
            {
                canvasRectangle.x += (-(canvasRectangle.width) / 2);
                canvasRectangle.y += (-(canvasRectangle.height) / 2);
            }

            screenPoint = roomGeometry.getScreenPoint(targetLocation);

            if(!screenPoint) return;

            if(screenPoint)
            {
                screenPoint.x = (screenPoint.x + renderingCanvas.screenOffsetX);
                screenPoint.y = (screenPoint.y + renderingCanvas.screenOffsetY);
                targetLocation.z = targetZ;
                targetLocation.x = (Math.round((offsetPoint.x * 2)) / 2);
                targetLocation.y = (Math.round((offsetPoint.y * 2)) / 2);
                if(!roomCamera.location)
                {
                    roomGeometry.location = targetLocation;
                    if(this.useOffsetScrolling)
                    {
                        roomCamera.initializeLocation(new Vector3d(0, 0, 0));
                    }
                    else
                    {
                        roomCamera.initializeLocation(targetLocation);
                    }
                }
                const targetScreenPoint = roomGeometry.getScreenPoint(targetLocation);
                const offsetTarget = new Vector3d(0, 0, 0);
                if(targetScreenPoint)
                {
                    offsetTarget.x = targetScreenPoint.x;
                    offsetTarget.y = targetScreenPoint.y;
                }
                if(((((((((screenPoint.x < canvasRectangle.left) || (screenPoint.x > canvasRectangle.right)) && (!(roomCamera.centeredLocX))) || (((screenPoint.y < canvasRectangle.top) || (screenPoint.y > canvasRectangle.bottom)) && (!(roomCamera.centeredLocY)))) || (((centeredX) && (!(roomCamera.centeredLocX))) && (!(roomCamera.screenWd == width)))) || (((centeredY) && (!(roomCamera.centeredLocY))) && (!(roomCamera.screenHt == height)))) || ((!(roomCamera.roomWd == bounds.width)) || (!(roomCamera.roomHt == bounds.height)))) || ((!(roomCamera.screenWd == width)) || (!(roomCamera.screenHt == height)))))
                {
                    roomCamera.limitedLocationX = limitedX;
                    roomCamera.limitedLocationY = limitedY;
                    if(this.useOffsetScrolling)
                    {
                        roomCamera.target = offsetTarget;
                    }
                    else
                    {
                        roomCamera.target = targetLocation;
                    }
                }
                else
                {
                    if(!limitedX) roomCamera.limitedLocationX = false;

                    if(!limitedY) roomCamera.limitedLocationY = false;
                }
            }

            roomCamera.centeredLocX = centeredX;
            roomCamera.centeredLocY = centeredY;
            roomCamera.screenWd = width;
            roomCamera.screenHt = height;
            roomCamera.scale = roomGeometry.scale;
            roomCamera.geometryUpdateId = roomGeometry.updateId;
            roomCamera.roomWd = bounds.width;
            roomCamera.roomHt = bounds.height;

            if(!this._sessionDataManager.isCameraFollowDisabled)
            {
                if(this.useOffsetScrolling)
                {
                    roomCamera.update(time, 8);
                }
                else
                {
                    roomCamera.update(time, 0.5);
                }
            }

            if(this.useOffsetScrolling)
            {
                this.setRoomInstanceRenderingCanvasOffset(this.activeRoomId, 1, new Point(-(roomCamera.location.x), -(roomCamera.location.y)));
            }
            else
            {
                roomGeometry.adjustLocation(roomCamera.location, 25);
            }
        }
        else
        {
            roomCamera.limitedLocationX = false;
            roomCamera.limitedLocationY = false;
            roomCamera.centeredLocX = false;
            roomCamera.centeredLocY = false;
        }
    }

    private getRoomCanvasRectangle(roomId: number, canvasId: number): Rectangle
    {
        const canvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);

        if(!canvas) return null;

        return new Rectangle(0, 0, canvas.width, canvas.height);
    }

    public getRoomObjectBoundingRectangle(roomId: number, objectId: number, category: number, canvasId: number, cropTop: boolean = false): Rectangle
    {
        const geometry = this.getRoomInstanceGeometry(roomId, canvasId);

        if(!geometry) return null;

        const roomObject = this.getRoomObject(roomId, objectId, category);

        if(!roomObject) return null;

        const visualization = roomObject.visualization;

        if(!visualization) return null;

        const rectangle = visualization.getBoundingRectangle(cropTop);
        const canvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);
        const scale = this.getCanvasTransformScale(canvas);
        const screenPoint = geometry.getScreenPoint(roomObject.getLocation());

        if(!screenPoint) return null;

        screenPoint.x = Math.round(screenPoint.x);
        screenPoint.y = Math.round(screenPoint.y);

        if(scale < 0)
        {
            // A flipped room projects the far corner of the rectangle first,
            // so the far edge becomes the near one and the size stays positive.
            rectangle.x = ((rectangle.x + rectangle.width) * scale);
            rectangle.y = ((rectangle.y + rectangle.height) * scale);
            rectangle.width = (rectangle.width * -scale);
            rectangle.height = (rectangle.height * -scale);
        }
        else
        {
            rectangle.x = (rectangle.x * scale);
            rectangle.y = (rectangle.y * scale);
            rectangle.width = (rectangle.width * scale);
            rectangle.height = (rectangle.height * scale);
        }

        screenPoint.x = (screenPoint.x * scale);
        screenPoint.y = (screenPoint.y * scale);

        rectangle.x += screenPoint.x;
        rectangle.y += screenPoint.y;

        if(!canvas) return null;

        const canvasWidth = (canvas.isFlipped ? -canvas.width : canvas.width);
        const canvasHeight = (canvas.isFlipped ? -canvas.height : canvas.height);

        rectangle.x += (Math.round(canvasWidth / 2) + canvas.screenOffsetX);
        rectangle.y += (Math.round(canvasHeight / 2) + canvas.screenOffsetY);

        return rectangle;
    }

    public getCanvasBoundingRectangle(canvasId: number): Rectangle
    {
        return this.getRoomObjectBoundingRectangle(this._activeRoomId, RoomEngine.ROOM_OBJECT_ID, RoomObjectCategory.ROOM, canvasId);
    }

    public getFurnitureFloorName(typeId: number): string
    {
        return this._roomContentLoader.getFurnitureFloorNameForTypeId(typeId);
    }

    public getFurnitureWallName(typeId: number, extra: string = null): string
    {
        return this._roomContentLoader.getFurnitureWallNameForTypeId(typeId, extra);
    }

    public getFurnitureFloorColorIndex(typeId: number): number
    {
        return this._roomContentLoader.getFurnitureFloorColorIndex(typeId);
    }

    public getFurnitureWallColorIndex(typeId: number): number
    {
        return this._roomContentLoader.getFurnitureWallColorIndex(typeId);
    }

    private getRoomInstanceData(roomId: number): RoomInstanceData
    {
        const existing = this._roomInstanceDatas.get(roomId);

        if(existing) return existing;

        const data = new RoomInstanceData(roomId);

        data.roomCamera.moveSpeed = Number(GetConfiguration().getValue<number>('room.camera.move.speed', RoomCamera.DEFAULT_MOVE_SPEED));

        this._roomInstanceDatas.set(data.roomId, data);

        return data;
    }

    public getRoomInstanceModelName(roomId: number): string
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return null;

        return instanceData.modelName;
    }

    public setRoomInstanceModelName(roomId: number, name: string): void
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return;

        instanceData.setModelName(name);
    }

    public getRoomTileObjectMap(roomId: number): ITileObjectMap
    {
        const roomInstance = this.getRoomInstanceData(roomId);

        if(!roomInstance) return null;

        return roomInstance.tileObjectMap;
    }

    private getCurrentRoomCamera(): RoomCamera
    {
        return this.getRoomCamera(this._activeRoomId);
    }

    private getRoomCamera(roomId: number): RoomCamera
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return null;

        return instanceData.roomCamera;
    }

    public getSelectedRoomObjectData(roomId: number): ISelectedRoomObjectData
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return null;

        return instanceData.selectedObject;
    }

    public setSelectedRoomObjectData(roomId: number, data: ISelectedRoomObjectData): void
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return null;

        instanceData.setSelectedObject(data);

        if(data) instanceData.setPlacedObject(null);
    }

    public getPlacedRoomObjectData(roomId: number): ISelectedRoomObjectData
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return null;

        return instanceData.placedObject;
    }

    public setPlacedRoomObjectData(roomId: number, data: ISelectedRoomObjectData): void
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return null;

        instanceData.setPlacedObject(data);
    }

    public cancelRoomObjectPlacement(): void
    {
        if(!this._roomObjectEventHandler) return;

        this._roomObjectEventHandler.cancelRoomObjectPlacement(this._activeRoomId);
    }

    public getFurnitureStackingHeightMap(roomId: number): IFurnitureStackingHeightMap
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return null;

        return instanceData.furnitureStackingHeightMap;
    }

    public setFurnitureStackingHeightMap(roomId: number, heightMap: IFurnitureStackingHeightMap): void
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return null;

        instanceData.setFurnitureStackingHeightMap(heightMap);
    }

    public getLegacyWallGeometry(roomId: number): ILegacyWallGeometry
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return null;

        return instanceData.legacyGeometry;
    }

    private createRoomObjectAndInitialize(roomId: number, objectId: number, type: string, category: number): IRoomObjectController
    {
        const instance = this.getRoomInstance(roomId);

        if(!instance) return null;

        const roomObject = instance.createRoomObjectAndInitalize(objectId, type, category) as IRoomObjectController;

        // AIR applyInvisibleFurniState: objects created while the room flag is on start with the invisible layers hidden.
        if(roomObject?.model && ((category === RoomObjectCategory.FLOOR) || (category === RoomObjectCategory.WALL)) && (instance.model.getValue<number>(RoomVariableEnum.INVISIBLE_FURNI) > 0))
        {
            roomObject.model.setValue(RoomObjectVariable.FURNITURE_INVISIBLE_LAYER, 1);
        }

        return roomObject;
    }

    public getTotalObjectsForManager(roomId: number, category: number): number
    {
        const instance = this.getRoomInstance(roomId);

        if(!instance) return 0;

        return instance.getTotalObjectsForManager(category);
    }

    public getRoomObject(roomId: number, objectId: number, category: number): IRoomObjectController
    {
        let roomIdString = this.getRoomId(roomId);

        if(roomId === 0) roomIdString = RoomEngine.TEMPORARY_ROOM;

        return this.getObject(roomIdString, objectId, category);
    }

    public getObject(roomId: string, objectId: number, category: number): IRoomObjectController
    {
        let roomInstance: IRoomInstance = null;

        if(this._roomManager) roomInstance = this._roomManager.getRoomInstance(roomId);

        if(!roomInstance) return null;

        let roomObject = (roomInstance.getRoomObject(objectId, category) as IRoomObjectController);

        if(!roomObject)
        {
            switch(category)
            {
                case RoomObjectCategory.FLOOR:
                    this.addObjectFurnitureFromData(this.getRoomIdFromString(roomId), objectId, null);

                    roomObject = (roomInstance.getRoomObject(objectId, category) as IRoomObjectController);
                    break;
                case RoomObjectCategory.WALL:
                    this.addObjectWallItemFromData(this.getRoomIdFromString(roomId), objectId, null);

                    roomObject = (roomInstance.getRoomObject(objectId, category) as IRoomObjectController);
                    break;
            }
        }

        return roomObject;
    }

    public getRoomObjectByIndex(roomId: number, index: number, category: number): IRoomObjectController
    {
        const instance = this.getRoomInstance(roomId);

        if(!instance) return null;

        return instance.getRoomObjectByIndex(index, category) as IRoomObjectController;
    }

    public getRoomObjectCategoryForType(type: string): number
    {
        return this._roomContentLoader.getCategoryForType(type);
    }

    public getRoomObjectCursor(roomId: number): IRoomObjectController
    {
        return this.getObject(this.getRoomId(roomId), RoomEngine.CURSOR_OBJECT_ID, RoomObjectCategory.CURSOR);
    }

    public getRoomObjectSelectionArrow(roomId: number): IRoomObjectController
    {
        return this.getObject(this.getRoomId(roomId), RoomEngine.ARROW_OBJECT_ID, RoomObjectCategory.CURSOR);
    }

    public getRoomOwnObject(roomId: number): IRoomObjectController
    {
        return this.getObject(this.getRoomId(roomId), RoomEngine.ROOM_OBJECT_ID, RoomObjectCategory.ROOM);
    }

    public getRoomObjectUser(roomId: number, objectId: number): IRoomObjectController
    {
        return this.getObject(this.getRoomId(roomId), objectId, RoomObjectCategory.UNIT);
    }

    public removeRoomObjectUser(roomId: number, objectId: number): void
    {
        const instance = this.getRoomInstance(roomId);

        if(instance && instance.getRoomObject(objectId, RoomObjectCategory.COMPANION)) instance.removeRoomObject(objectId, RoomObjectCategory.COMPANION);

        return this.removeRoomObject(roomId, objectId, RoomObjectCategory.UNIT);
    }

    public addRoomObjectCompanion(roomId: number, ownerIndex: number, assetKey: string, isOwn: boolean, animate: boolean): boolean
    {
        if(!CompanionAssetLibrary.isValidKey(assetKey)) return false;

        const instance = this.getRoomInstance(roomId);

        if(!instance) return false;

        const owner = instance.getRoomObject(ownerIndex, RoomObjectCategory.UNIT) as IRoomObjectController;

        if(!owner) return false;

        let object = instance.getRoomObject(ownerIndex, RoomObjectCategory.COMPANION) as IRoomObjectController;
        let created = false;

        if(object)
        {
            const current = object.logic;

            if(!(current instanceof CompanionLogic) || (current.state.assetKey !== assetKey) || (current.state.despawnStart >= 0) || (current.owner !== owner))
            {
                instance.removeRoomObject(ownerIndex, RoomObjectCategory.COMPANION);

                object = null;
            }
        }

        if(!object)
        {
            object = this.createRoomObjectAndInitialize(roomId, ownerIndex, RoomObjectVisualizationType.COMPANION, RoomObjectCategory.COMPANION);
            created = true;
        }

        if(!object) return false;

        const logic = object.logic;

        if(!(logic instanceof CompanionLogic))
        {
            instance.removeRoomObject(ownerIndex, RoomObjectCategory.COMPANION);

            return false;
        }

        logic.configure(assetKey, ownerIndex, isOwn);
        logic.setOwner(owner);

        if(created) logic.spawn(GetTickerTime(), animate);

        return true;
    }

    public removeRoomObjectCompanion(roomId: number, ownerIndex: number, animate: boolean): void
    {
        const instance = this.getRoomInstance(roomId);

        if(!instance) return;

        const object = instance.getRoomObject(ownerIndex, RoomObjectCategory.COMPANION) as IRoomObjectController;

        if(!object) return;

        const logic = object.logic;

        if(!animate || !(logic instanceof CompanionLogic))
        {
            instance.removeRoomObject(ownerIndex, RoomObjectCategory.COMPANION);

            return;
        }

        if(logic.state.despawnStart >= 0) return;

        const assets = CompanionAssetLibrary.get(logic.state.assetKey);

        if(!assets || !assets.ready)
        {
            instance.removeRoomObject(ownerIndex, RoomObjectCategory.COMPANION);

            return;
        }

        const despawn = assets.getAnimation('despawn');
        const duration = ((despawn && despawn.duration) || 700) + 80;

        logic.despawn(GetTickerTime(), true);

        setTimeout(() =>
        {
            const current = this.getRoomInstance(roomId);

            if(!current || (current.getRoomObject(ownerIndex, RoomObjectCategory.COMPANION) !== object)) return;

            current.removeRoomObject(ownerIndex, RoomObjectCategory.COMPANION);
        }, duration);
    }

    public showRoomObjectCompanionReward(roomId: number, ownerIndex: number, amount: number): boolean
    {
        const instance = this.getRoomInstance(roomId);

        if(!instance) return false;

        const object = instance.getRoomObject(ownerIndex, RoomObjectCategory.COMPANION) as IRoomObjectController;

        if(!object) return false;

        const logic = object.logic;

        if(!(logic instanceof CompanionLogic) || (logic.state.despawnStart >= 0)) return false;

        logic.reward(GetTickerTime(), Math.max(0, Math.floor(amount) || 0));

        return true;
    }

    public getRoomObjectCompanion(roomId: number, ownerIndex: number): IRoomObjectController
    {
        const instance = this.getRoomInstance(roomId);

        if(!instance) return null;

        const object = instance.getRoomObject(ownerIndex, RoomObjectCategory.COMPANION) as IRoomObjectController;

        if(!object || !(object.logic instanceof CompanionLogic) || (object.logic.state.despawnStart >= 0)) return null;

        return object;
    }

    public updateRoomObjectUserAura(roomId: number, objectId: number, aura: string): boolean
    {
        const object = this.getRoomObject(roomId, objectId, RoomObjectCategory.UNIT);

        if(!object || !object.model) return false;

        object.model.setValue(RoomObjectVariable.FIGURE_AURA, (aura || ''));

        return true;
    }

    public createRoomObjectUser(roomId: number, objectId: number, type: string): IRoomObjectController
    {
        return this.createRoomObjectAndInitialize(roomId, objectId, type, RoomObjectCategory.UNIT);
    }

    public addRoomObjectSnowWar(roomId: number, objectId: number, location: IVector3D, category: number): boolean
    {
        const type = (category === RoomEngine.SNOWWAR_SPLASH_CATEGORY) ? RoomObjectVisualizationType.GAME_SNOWSPLASH : RoomObjectVisualizationType.GAME_SNOWBALL;
        const object = this.createRoomObjectAndInitialize(roomId, objectId, type, category);

        if(!object) return false;

        object.processUpdateMessage(new RoomObjectUpdateMessage(location, null));

        return true;
    }

    public updateRoomObjectSnowWar(roomId: number, objectId: number, location: IVector3D, category: number): boolean
    {
        const object = this.getObject(this.getRoomId(roomId), objectId, category);

        if(!object) return false;

        object.processUpdateMessage(new RoomObjectUpdateMessage(location, null));

        return true;
    }

    public removeRoomObjectSnowWar(roomId: number, objectId: number, category: number): void
    {
        this.removeRoomObject(roomId, objectId, category);
    }

    /** Routes the room's mouse input to a client-run game (AIR `isGameMode` + `gameEngine`); null restores normal handling. */
    public setRoomGameInputHandler(roomId: number, handler: IRoomGameInputHandler): void
    {
        this._roomObjectEventHandler.setGameInputHandler(roomId, handler);
    }

    public getRoomObjectFloor(roomId: number, objectId: number): IRoomObjectController
    {
        return this.getObject(this.getRoomId(roomId), objectId, RoomObjectCategory.FLOOR);
    }

    public createRoomObjectFloor(roomId: number, id: number, type: string): IRoomObjectController
    {
        return this.createRoomObjectAndInitialize(roomId, id, type, RoomObjectCategory.FLOOR);
    }

    public removeRoomObjectFloor(roomId: number, objectId: number, userId: number = -1, refreshTileMap: boolean = false): void
    {
        const roomInstanceData = this.getRoomInstanceData(roomId);

        if(roomInstanceData) roomInstanceData.removePendingFunitureFloor(objectId);

        // Temporary and Builders Club furni never fly to the inventory (AIR room/class_56.as:3923).
        if((this._sessionDataManager.userId === userId) && !IsBuildersClubFurniId(objectId) && !IsTemporaryFurniId(objectId))
        {
            const roomObject = this.getRoomObject(roomId, objectId, RoomObjectCategory.FLOOR);

            if(roomObject)
            {
                const screenLocation = this.getRoomObjectScreenLocation(roomId, objectId, RoomObjectCategory.FLOOR, this._activeRoomActiveCanvas);

                if(screenLocation)
                {
                    const disabledPickingAnimation = (roomObject.model.getValue<number>(RoomObjectVariable.FURNITURE_DISABLE_PICKING_ANIMATION) === 1);

                    if(!disabledPickingAnimation)
                    {
                        const typeId = roomObject.model.getValue<number>(RoomObjectVariable.FURNITURE_TYPE_ID);
                        const extras = roomObject.model.getValue<string>(RoomObjectVariable.FURNITURE_EXTRAS);
                        const dataKey = roomObject.model.getValue<number>(RoomObjectVariable.FURNITURE_DATA_FORMAT);
                        const objectData = ObjectDataFactory.getData(dataKey);
                        const icon = this.getFurnitureFloorIcon(typeId, null, extras, objectData);

                        if(icon && icon.data)
                        {
                            (async () =>
                            {
                                const image = await icon.getImage();
                                const event = new VoltToolbarAnimateIconEvent(image, screenLocation.x, screenLocation.y);

                                event.iconName = ToolbarIconEnum.INVENTORY;

                                GetEventDispatcher().dispatchEvent(event);
                            })();
                        }
                    }
                }
            }
        }

        this.removeRoomObject(roomId, objectId, RoomObjectCategory.FLOOR);
        this.setMouseDefault(roomId, RoomObjectCategory.FLOOR, objectId);

        if(refreshTileMap) this.refreshTileObjectMap(roomId, 'RoomEngine.disposeObjectFurniture()');
    }

    public getRoomObjectWall(roomId: number, objectId: number): IRoomObjectController
    {
        return this.getObject(this.getRoomId(roomId), objectId, RoomObjectCategory.WALL);
    }

    public removeRoomObjectWall(roomId: number, objectId: number, userId: number = -1): void
    {
        // Temporary and Builders Club furni never fly to the inventory (AIR room/class_56.as:4209).
        if((this._sessionDataManager.userId === userId) && !IsBuildersClubFurniId(objectId) && !IsTemporaryFurniId(objectId))
        {
            const roomObject = this.getRoomObject(roomId, objectId, RoomObjectCategory.WALL);

            if(roomObject && (roomObject.type.indexOf('post_it') === -1) && (roomObject.type.indexOf('external_image_wallitem') === -1))
            {
                const screenLocation = this.getRoomObjectScreenLocation(roomId, objectId, RoomObjectCategory.WALL, this._activeRoomActiveCanvas);

                if(screenLocation)
                {
                    const typeId = roomObject.model.getValue<number>(RoomObjectVariable.FURNITURE_TYPE_ID);
                    const objectData = roomObject.model.getValue<string>(RoomObjectVariable.FURNITURE_DATA);
                    const icon = this.getFurnitureWallIcon(typeId, null, objectData);

                    if(icon && icon.data)
                    {
                        (async () =>
                        {
                            const image = await icon.getImage();

                            if(GetEventDispatcher())
                            {
                                const event = new VoltToolbarAnimateIconEvent(image, screenLocation.x, screenLocation.y);

                                event.iconName = ToolbarIconEnum.INVENTORY;

                                GetEventDispatcher().dispatchEvent(event);
                            }
                        })();
                    }
                }
            }
        }

        this.removeRoomObject(roomId, objectId, RoomObjectCategory.WALL);
        this.updateRoomObjectMask(roomId, objectId, false);
        this.setMouseDefault(roomId, RoomObjectCategory.WALL, objectId);
    }

    public createRoomObjectWall(roomId: number, id: number, type: string): IRoomObjectController
    {
        return this.createRoomObjectAndInitialize(roomId, id, type, RoomObjectCategory.WALL);
    }

    private removeRoomObject(roomId: number, objectId: number, category: number): void
    {
        const instance = this.getRoomInstance(roomId);

        if(!instance) return null;

        instance.removeRoomObject(objectId, category);
        this.pruneBadgeImageListeners();

        this._cinematicCameras.get(roomId)?.onObjectRemoved(objectId, category);

        if(GetEventDispatcher()) GetEventDispatcher().dispatchEvent(new RoomEngineObjectEvent(RoomEngineObjectEvent.REMOVED, roomId, objectId, category));
    }

    public addFurnitureFloor(roomId: number, id: number, typeId: number, location: IVector3D, direction: IVector3D, state: number, objectData: IObjectData, extra: number = NaN, expires: number = -1, usagePolicy: number = 0, ownerId: number = 0, ownerName: string = '', synchronized: boolean = true, realRoomObject: boolean = true, sizeZ: number = -1): boolean
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return false;

        const furnitureData = new RoomFurnitureData(id, typeId, null, location, direction, state, objectData, extra, expires, usagePolicy, ownerId, ownerName, synchronized, realRoomObject, sizeZ);

        instanceData.addPendingFurnitureFloor(furnitureData);

        return true;
    }

    public addFurnitureFloorByTypeName(roomId: number, id: number, typeName: string, location: IVector3D, direction: IVector3D, state: number, objectData: IObjectData, extra: number = NaN, expires: number = -1, usagePolicy: number = 0, ownerId: number = 0, ownerName: string = '', synchronized: boolean = true, realRoomObject: boolean = true, sizeZ: number = -1): boolean
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return false;

        const furnitureData = new RoomFurnitureData(id, 0, typeName, location, direction, state, objectData, extra, expires, usagePolicy, ownerId, ownerName, synchronized, realRoomObject, sizeZ);

        instanceData.addPendingFurnitureFloor(furnitureData);

        return true;
    }

    public addFurnitureWall(roomId: number, id: number, typeId: number, location: IVector3D, direction: IVector3D, state: number, extra: string, expires: number = -1, usagePolicy: number = 0, ownerId: number = 0, ownerName: string = '', realRoomObject: boolean = true): boolean
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(!instanceData) return false;

        const objectData = new LegacyDataType();

        objectData.setString(extra);

        const furnitureData = new RoomFurnitureData(id, typeId, null, location, direction, state, objectData, NaN, expires, usagePolicy, ownerId, ownerName, true, realRoomObject, -1);

        instanceData.addPendingFurnitureWall(furnitureData);

        return true;
    }

    public updateRoomObjectFloor(roomId: number, objectId: number, location: IVector3D, direction: IVector3D, state: number, data: IObjectData, extra: number = null): boolean
    {
        const object = this.getRoomObjectFloor(roomId, objectId);

        if(!object) return false;

        object.processUpdateMessage(new RoomObjectUpdateMessage(location, direction));
        object.processUpdateMessage(new ObjectDataUpdateMessage(state, data, extra));

        if(object.model && (extra === 2147483001))
        {
            object.model.setValue(RoomObjectVariable.FURNITURE_IS_VARIABLE_HEIGHT, 1);
            object.model.setValue(RoomObjectVariable.FURNITURE_IS_WALK_HEIGHT_HELPER, 1);
        }

        return true;
    }

    /**
     * AIR WIN63-202610131318-860371703 `room/class_56.as` `updateFurnitureColor`: writes the new `r`, `g`, `b`
     * into each furni's MapData and replays it as a data update, keeping its state and unique serial.
     */
    public updateFurnitureColor(roomId: number, objectIds: number[], red: number, green: number, blue: number): void
    {
        if(!objectIds) return;

        for(const objectId of objectIds)
        {
            const object = this.getRoomObjectFloor(roomId, objectId);

            if(!object || !object.model) continue;

            const data = new MapDataType();

            data.initializeFromRoomObjectModel(object.model);
            data.setValue('r', String(red));
            data.setValue('g', String(green));
            data.setValue('b', String(blue));

            this.updateRoomObjectFloor(roomId, objectId, null, null, object.getState(0), data);
        }
    }

    public updateRoomObjectWall(roomId: number, objectId: number, location: IVector3D, direction: IVector3D, state: number, extra: string = null): boolean
    {
        const object = this.getRoomObjectWall(roomId, objectId);

        if(!object || !object.logic) return false;

        const updateMessage = new RoomObjectUpdateMessage(location, direction);
        const data = new LegacyDataType();
        const dataUpdateMessage = new ObjectDataUpdateMessage(state, data);

        data.setString(extra);

        object.logic.processUpdateMessage(updateMessage);
        object.logic.processUpdateMessage(dataUpdateMessage);

        this.updateRoomObjectMask(roomId, objectId);

        return true;
    }

    public updateRoomObjectWallItemData(roomId: number, objectId: number, data: string): boolean
    {
        const object = this.getRoomObjectWall(roomId, objectId);

        if(!object || !object.logic) return false;

        object.logic.processUpdateMessage(new ObjectItemDataUpdateMessage(data));

        return true;
    }

    public updateRoomObjectFloorHeight(roomId: number, objectId: number, height: number): boolean
    {
        const object = this.getRoomObjectFloor(roomId, objectId);

        if(!object) return false;

        object.processUpdateMessage(new ObjectHeightUpdateMessage(null, null, height));

        return true;
    }

    public updateRoomObjectFloorExpiration(roomId: number, objectId: number, expires: number): boolean
    {
        const object = this.getRoomObjectFloor(roomId, objectId);

        if(!object) return false;

        object.model.setValue(RoomObjectVariable.FURNITURE_EXPIRY_TIME, expires);
        object.model.setValue(RoomObjectVariable.FURNITURE_EXPIRTY_TIMESTAMP, GetTickerTime());

        return true;
    }

    public updateRoomObjectWallExpiration(roomId: number, objectId: number, expires: number): boolean
    {
        const object = this.getRoomObjectWall(roomId, objectId);

        if(!object) return false;

        object.model.setValue(RoomObjectVariable.FURNITURE_EXPIRY_TIME, expires);
        object.model.setValue(RoomObjectVariable.FURNITURE_EXPIRTY_TIMESTAMP, GetTickerTime());

        return true;
    }

    public updateRoomObjectMask(roomId: number, objectId: number, addMask: boolean = true): void
    {
        const maskName = RoomObjectCategory.WALL + '_' + objectId;
        const roomObject = this.getRoomObjectWall(roomId, objectId);

        let maskUpdate: ObjectRoomMaskUpdateMessage = null;

        if(roomObject && roomObject.model)
        {
            if(roomObject.model.getValue<number>(RoomObjectVariable.FURNITURE_USES_PLANE_MASK) > 0)
            {
                const maskType = roomObject.model.getValue<string>(RoomObjectVariable.FURNITURE_PLANE_MASK_TYPE);
                const location = roomObject.getLocation();

                if(addMask) maskUpdate = new ObjectRoomMaskUpdateMessage(ObjectRoomMaskUpdateMessage.ADD_MASK, maskName, maskType, location);
                else maskUpdate = new ObjectRoomMaskUpdateMessage(ObjectRoomMaskUpdateMessage.REMOVE_MASK, maskName);
            }
        }
        else
        {
            maskUpdate = new ObjectRoomMaskUpdateMessage(ObjectRoomMaskUpdateMessage.REMOVE_MASK, maskName);
        }

        const roomOwnObject = this.getRoomOwnObject(roomId);

        if(roomOwnObject && roomOwnObject.logic && maskUpdate) roomOwnObject.logic.processUpdateMessage(maskUpdate);
    }

    public rollRoomObjectFloor(roomId: number, objectId: number, location: IVector3D, targetLocation: IVector3D, duration: number = ObjectMoveUpdateMessage.DEFAULT_DURATION, direction: IVector3D = null, elapsed: number = 0, anchorObject: IRoomObjectController = null, anchorOffset: IVector3D = null, canonicalWired: CanonicalWiredMovement = null): void
    {
        if(!ObjectMoveUpdateMessage.validCanonical(location, targetLocation, direction, duration, canonicalWired)) return;

        const object = this.getRoomObjectFloor(roomId, objectId);

        if(!object) return;

        object.processUpdateMessage(new ObjectMoveUpdateMessage(location, targetLocation, direction, !!targetLocation, duration, elapsed, anchorObject, anchorOffset, canonicalWired));
    }

    public updateRoomObjectWallLocation(roomId: number, objectId: number, location: IVector3D, targetLocation: IVector3D = null, duration: number = ObjectMoveUpdateMessage.DEFAULT_DURATION): boolean
    {
        const roomObject = this.getRoomObjectWall(roomId, objectId);

        if(!roomObject) return false;

        const direction = targetLocation ? roomObject.getDirection() : null;
        const canonicalWired = targetLocation ? {} : null;

        if(!ObjectMoveUpdateMessage.validCanonical(location, targetLocation, direction, duration, canonicalWired)) return false;

        if(roomObject.logic) roomObject.logic.processUpdateMessage(new ObjectMoveUpdateMessage(location, targetLocation, direction,
            !!targetLocation, duration, 0, null, null, canonicalWired));

        this.updateRoomObjectMask(roomId, objectId);

        return true;
    }

    public getFurniLocation(roomId: number, objectId: number, isWallItem: boolean): string
    {
        return isWallItem
            ? this.getRoomObjectWall(roomId, objectId).getLocation().toString()
            : this.getRoomObjectFloor(roomId, objectId).getLocation().toString();
    }

    public getFurniDirection(roomId: number, objectId: number, isWallItem: boolean): string
    {
        return isWallItem
            ? this.getRoomObjectWall(roomId, objectId).getDirection().toString()
            : this.getRoomObjectFloor(roomId, objectId).getDirection().toString();
    }

    public getFurniState(roomId: number, objectId: number, isWallItem: boolean): number
    {
        return isWallItem
            ? this.getRoomObjectWall(roomId, objectId).getState()
            : this.getRoomObjectFloor(roomId, objectId).getState();
    }

    public addRoomObjectUser(roomId: number, objectId: number, location: IVector3D, direction: IVector3D, headDirection: number, type: number, figure: string): boolean
    {
        const existing = this.getRoomObjectUser(roomId, objectId);

        if(existing) return false;

        let objectType = RoomObjectUserType.getTypeString(type);

        if(objectType === RoomObjectUserType.PET) objectType = this.getPetType(figure);

        const object = this.createRoomObjectUser(roomId, objectId, objectType);

        if(!object) return false;

        //object.model.setValue(RoomObjectVariable.FIGURE_HIGHLIGHT_ENABLE, 1);

        object.processUpdateMessage(new ObjectAvatarUpdateMessage(this.fixedUserLocation(roomId, location), null, direction, headDirection, false, 0));

        if(figure) object.processUpdateMessage(new ObjectAvatarFigureUpdateMessage(figure));

        if(GetEventDispatcher()) GetEventDispatcher().dispatchEvent(new RoomEngineObjectEvent(RoomEngineObjectEvent.ADDED, roomId, objectId, RoomObjectCategory.UNIT));

        return true;
    }

    public updateRoomObjectUserLocation(roomId: number, objectId: number, location: IVector3D, targetLocation: IVector3D, canStandUp: boolean = false, baseY: number = 0, direction: IVector3D = null, headDirection: number = NaN, skipLocationFix: boolean = false, isSlide: boolean = false, duration: number = ObjectMoveUpdateMessage.DEFAULT_DURATION, canonicalWired: CanonicalWiredMovement = null): boolean
    {
        if(!ObjectMoveUpdateMessage.validCanonical(location, targetLocation, direction, duration, canonicalWired)
            || (canonicalWired && !Number.isFinite(headDirection))) return false;

        const object = this.getRoomObjectUser(roomId, objectId);

        if(!object) return false;

        if(!location) location = object.getLocation();

        if(!direction) direction = object.getDirection();

        if(isNaN(headDirection)) headDirection = object.model.getValue<number>(RoomObjectVariable.HEAD_DIRECTION);

        const fixedLoc = skipLocationFix ? location : this.fixedUserLocation(roomId, location);
        const fixedTarget = skipLocationFix ? targetLocation : this.fixedUserLocation(roomId, targetLocation);

        object.processUpdateMessage(new ObjectAvatarUpdateMessage(fixedLoc, fixedTarget, direction, headDirection, canStandUp, baseY, isSlide, duration, canonicalWired));

        const roomSession = this._roomSessionManager.getSession(roomId);

        if(roomSession && (roomSession.ownRoomIndex === objectId) && targetLocation)
        {
            GetEventDispatcher().dispatchEvent(new RoomToObjectOwnAvatarMoveEvent(RoomToObjectOwnAvatarMoveEvent.ROAME_MOVE_TO, targetLocation));
        }

        return true;
    }

    private fixedUserLocation(roomId: number, location: IVector3D): IVector3D
    {
        if(!location) return null;

        const heightMap = this.getFurnitureStackingHeightMap(roomId);
        const wallGeometry = this.getLegacyWallGeometry(roomId);

        if(!heightMap || !wallGeometry) return location;

        let altitude = location.z;
        const tileHeight = heightMap.getTileHeight(location.x, location.y);
        const wallHeight = wallGeometry.getHeight(location.x, location.y);

        if((Math.abs((altitude - tileHeight)) < 0.1) && (Math.abs((tileHeight - wallHeight)) < 0.1))
        {
            altitude = wallGeometry.getFloorAltitude(location.x, location.y);
        }

        return new Vector3d(location.x, location.y, altitude);
    }

    public updateRoomObjectUserAction(roomId: number, objectId: number, action: string, value: number, parameter: string = null): boolean
    {
        const object = this.getRoomObjectUser(roomId, objectId);

        if(!object) return false;

        let message: ObjectStateUpdateMessage = null;

        switch(action)
        {
            case RoomObjectVariable.FIGURE_TALK:
                message = new ObjectAvatarChatUpdateMessage(value);
                break;
            case RoomObjectVariable.FIGURE_SLEEP:
                message = new ObjectAvatarSleepUpdateMessage(value === 1);
                break;
            case RoomObjectVariable.FIGURE_IS_TYPING:
                message = new ObjectAvatarTypingUpdateMessage(value === 1);
                break;
            case RoomObjectVariable.FIGURE_IS_MUTED:
                message = new ObjectAvatarMutedUpdateMessage(value === 1);
                break;
            case RoomObjectVariable.FIGURE_CARRY_OBJECT:
                message = new ObjectAvatarCarryObjectUpdateMessage(value, parameter);
                break;
            case RoomObjectVariable.FIGURE_USE_OBJECT:
                message = new ObjectAvatarUseObjectUpdateMessage(value);
                break;
            case RoomObjectVariable.FIGURE_DANCE:
                message = new ObjectAvatarDanceUpdateMessage(value);
                break;
            case RoomObjectVariable.FIGURE_GAINED_EXPERIENCE:
                message = new ObjectAvatarExperienceUpdateMessage(value);
                break;
            case RoomObjectVariable.FIGURE_NUMBER_VALUE:
                message = new ObjectAvatarPlayerValueUpdateMessage(value);
                break;
            case RoomObjectVariable.FIGURE_SIGN:
                message = new ObjectAvatarSignUpdateMessage(value);
                break;
            case RoomObjectVariable.FIGURE_EXPRESSION:
                message = new ObjectAvatarExpressionUpdateMessage(value);
                break;
            case RoomObjectVariable.FIGURE_IS_PLAYING_GAME:
                message = new ObjectAvatarPlayingGameUpdateMessage(value === 1);
                break;
            case RoomObjectVariable.FIGURE_GUIDE_STATUS:
                message = new ObjectAvatarGuideStatusUpdateMessage(value);
                break;
            case RoomObjectVariable.FIGURE_HABBICON:
                message = new ObjectAvatarHabbiconUpdateMessage(value);
                break;
        }

        if(!message) return false;

        object.processUpdateMessage(message);

        return true;
    }

    public updateRoomObjectUserFigure(roomId: number, objectId: number, figure: string, gender: string = null, subType: string = null, isRiding: boolean = false): boolean
    {
        const object = this.getRoomObjectUser(roomId, objectId);

        if(!object) return false;

        object.processUpdateMessage(new ObjectAvatarFigureUpdateMessage(figure, gender, subType, isRiding));

        return true;
    }

    public updateRoomObjectUserFlatControl(roomId: number, objectId: number, level: string): boolean
    {
        const object = this.getRoomObjectUser(roomId, objectId);

        if(!object) return false;

        object.processUpdateMessage(new ObjectAvatarFlatControlUpdateMessage(parseInt(level)));

        return true;
    }

    public updateRoomObjectUserEffect(roomId: number, objectId: number, effectId: number, delay: number = 0): boolean
    {
        const object = this.getRoomObjectUser(roomId, objectId);

        if(!object) return false;

        object.processUpdateMessage(new ObjectAvatarEffectUpdateMessage(effectId, delay));

        return true;
    }

    public updateRoomObjectUserGesture(roomId: number, objectId: number, gestureId: number): boolean
    {
        const object = this.getRoomObjectUser(roomId, objectId);

        if(!object) return false;

        object.processUpdateMessage(new ObjectAvatarGestureUpdateMessage(gestureId));

        return true;
    }

    public updateRoomObjectUserPetGesture(roomId: number, objectId: number, gesture: string): boolean
    {
        const object = this.getRoomObjectUser(roomId, objectId);

        if(!object) return false;

        object.processUpdateMessage(new ObjectAvatarPetGestureUpdateMessage(gesture));

        return true;
    }

    public updateRoomObjectUserPosture(roomId: number, objectId: number, type: string, parameter: string = null): boolean
    {
        const object = this.getRoomObjectUser(roomId, objectId);

        if(!object) return false;

        object.processUpdateMessage(new ObjectAvatarPostureUpdateMessage(type, parameter));

        return true;
    }

    public updateRoomObjectUserOwn(roomId: number, objectId: number): void
    {
        const object = this.getRoomObjectUser(roomId, objectId);

        if(!object) return;

        object.processUpdateMessage(new ObjectAvatarOwnMessage());
    }

    public useRoomObject(objectId: number, category: number): boolean
    {
        const roomObject = this.getRoomObject(this._activeRoomId, objectId, category);

        if(roomObject)
        {
            const eventHandler = roomObject.logic;

            if(eventHandler)
            {
                eventHandler.useObject();

                return true;
            }
        }

        return false;
    }

    public objectInitialized(roomId: string, objectId: number, category: number): void
    {
        const id = this.getRoomIdFromString(roomId);

        if(category === RoomObjectCategory.WALL)
        {
            this.updateRoomObjectMask(id, objectId);
        }

        const object = this.getRoomObject(id, objectId, category);

        if(object && object.model && object.logic)
        {
            const dataFormat = object.model.getValue<number>(RoomObjectVariable.FURNITURE_DATA_FORMAT);

            if(!isNaN(dataFormat))
            {
                const data = ObjectDataFactory.getData(dataFormat);

                data.initializeFromRoomObjectModel(object.model);

                object.processUpdateMessage(new ObjectDataUpdateMessage(object.getState(0), data));
            }

            GetEventDispatcher().dispatchEvent(new RoomEngineObjectEvent(RoomEngineObjectEvent.CONTENT_UPDATED, id, objectId, category));
        }

        if(roomId !== RoomEngine.TEMPORARY_ROOM) this.addObjectToTileMap(id, object);

        this._roomsWithInitializedObjects.add(id);
    }

    /** AIR RoomManager: a room reports its objects initialized once the last pending content arrives. */
    private reportInitializedRooms(): void
    {
        for(const roomId of this._roomsWithInitializedObjects)
        {
            const instance = this.getRoomInstance(roomId) as RoomInstance;

            if(!instance) continue;

            if(instance.hasUninitializedObjects())
            {
                this._initializedRooms.delete(roomId);

                continue;
            }

            if(this._initializedRooms.has(roomId)) continue;

            this._initializedRooms.add(roomId);
            this.objectsInitialized(this.getRoomId(roomId));
        }

        this._roomsWithInitializedObjects.clear();
    }

    public changeObjectModelData(roomId: number, objectId: number, category: number, numberKey: string, numberValue: number): boolean
    {
        const roomObject = this.getObject(this.getRoomId(roomId), objectId, category);

        if(!roomObject || !roomObject.logic) return false;

        const message = new ObjectModelDataUpdateMessage(numberKey, numberValue);

        roomObject.processUpdateMessage(message);

        return true;
    }

    public changeObjectState(roomId: number, objectId: number, category: number): void
    {
        const roomObject = this.getObject(this.getRoomId(roomId), objectId, category);

        if(!roomObject || !roomObject.model) return;

        let stateIndex = roomObject.model.getValue<number>(RoomObjectVariable.FURNITURE_AUTOMATIC_STATE_INDEX);

        if(isNaN(stateIndex)) stateIndex = 1;
        else stateIndex = (stateIndex + 1);

        roomObject.model.setValue(RoomObjectVariable.FURNITURE_AUTOMATIC_STATE_INDEX, stateIndex);

        const objectDataKey = roomObject.model.getValue<number>(RoomObjectVariable.FURNITURE_DATA_FORMAT);
        const objectData = ObjectDataFactory.getData(objectDataKey);

        objectData.initializeFromRoomObjectModel(roomObject.model);

        if(roomObject.logic) roomObject.logic.processUpdateMessage(new ObjectDataUpdateMessage(stateIndex, objectData));
    }

    private removeIdleBadgeImageListener(): void
    {
        if(this._badgeListenerObjects.size || !this._badgeImageReadyCallback) return;

        GetEventDispatcher().removeEventListener(BadgeImageReadyEvent.IMAGE_READY, this._badgeImageReadyCallback);
        this._badgeImageReadyCallback = null;
    }

    private pruneBadgeImageListeners(): void
    {
        if(!this._badgeListenerObjects) return;

        for(const [badgeId, listeners] of this._badgeListenerObjects)
        {
            const live = listeners.filter(listener => !!listener.object?.logic);

            if(live.length) this._badgeListenerObjects.set(badgeId, live);
            else this._badgeListenerObjects.delete(badgeId);
        }

        this.removeIdleBadgeImageListener();
    }

    public loadRoomObjectBadgeImage(roomId: number, objectId: number, objectCategory: number, badgeId: string, groupBadge: boolean = true): void
    {
        let roomObject: IRoomObjectController = null;

        if(roomId === 0)
        {
            const room = this._roomManager.getRoomInstance(RoomEngine.TEMPORARY_ROOM);

            if(room) roomObject = (room.getRoomObject(objectId, objectCategory) as IRoomObjectController);
        }
        else
        {
            roomObject = this.getRoomObjectFloor(roomId, objectId);
        }

        if(!roomObject || !roomObject.logic) return;

        // Temporary image objects may have been disposed directly by the room instance.
        this.pruneBadgeImageListeners();

        let badgeName = (groupBadge) ? this._sessionDataManager.loadGroupBadgeImage(badgeId) : this._sessionDataManager.loadBadgeImage(badgeId);

        if(!badgeName)
        {
            badgeName = 'loading_icon';

            if(!this._badgeListenerObjects) this._badgeListenerObjects = new Map();

            if(!this._badgeImageReadyCallback)
            {
                this._badgeImageReadyCallback = (event: BadgeImageReadyEvent) =>
                {
                    const listeners = this._badgeListenerObjects && this._badgeListenerObjects.get(event.badgeId);

                    if(!listeners) return;

                    for(const listener of listeners)
                    {
                        if(!listener?.object?.logic) continue;

                        this.putBadgeInObjectAssets(listener.object, event.badgeId, listener.groupBadge);

                        const badgeName = (listener.groupBadge) ? this._sessionDataManager.loadGroupBadgeImage(event.badgeId) : this._sessionDataManager.loadBadgeImage(event.badgeId);

                        if(listener.object && listener.object.logic) listener.object.logic.processUpdateMessage(new ObjectGroupBadgeUpdateMessage(event.badgeId, badgeName));
                    }

                    this._badgeListenerObjects.delete(event.badgeId);

                    this.removeIdleBadgeImageListener();
                };

                GetEventDispatcher().addEventListener(BadgeImageReadyEvent.IMAGE_READY, this._badgeImageReadyCallback);
            }

            let listeners = this._badgeListenerObjects.get(badgeId);

            if(!listeners) listeners = [];

            listeners.push(new RoomObjectBadgeImageAssetListener(roomObject, groupBadge));

            this._badgeListenerObjects.set(badgeId, listeners);
        }
        else
        {
            this.putBadgeInObjectAssets(roomObject, badgeId, groupBadge);
        }

        roomObject.logic.processUpdateMessage(new ObjectGroupBadgeUpdateMessage(badgeId, badgeName));
    }

    private putBadgeInObjectAssets(object: IRoomObjectController, badgeId: string, groupBadge: boolean = false): void
    {
        const badgeName = (groupBadge) ? this._sessionDataManager.loadGroupBadgeImage(badgeId) : this._sessionDataManager.loadBadgeImage(badgeId);
        const badgeImage = (groupBadge) ? this._sessionDataManager.getGroupBadgeImage(badgeId) : this._sessionDataManager.getBadgeImage(badgeId);

        if(!badgeImage) return;

        this._roomContentLoader.addAssetToCollection(object.type, badgeName, badgeImage, false);

        const smallBadge = this.createHalfScaleBadge(badgeImage);

        if(smallBadge) this._roomContentLoader.addAssetToCollection(object.type, (badgeName + '_32'), smallBadge, false);
    }

    private createHalfScaleBadge(texture: Texture): Texture
    {
        if(!texture || !texture.source) return null;

        const halfWidth = Math.max(1, Math.round(texture.width / 2));
        const halfHeight = Math.max(1, Math.round(texture.height / 2));

        const matrix = new Matrix();

        matrix.scale((halfWidth / texture.width), (halfHeight / texture.height));

        return TextureUtils.writeToTexture(new Sprite(texture), GetTexturePool().getTexture(halfWidth, halfHeight), true, matrix);
    }

    public dispatchMouseEvent(canvasId: number, x: number, y: number, type: string, altKey: boolean, ctrlKey: boolean, shiftKey: boolean, buttonDown: boolean): void
    {
        const canvas = this.getRoomInstanceRenderingCanvas(this._activeRoomId, canvasId);

        if(!canvas) return;

        // AIR handleRoomCanvasMouseEvent: ctrl+alt+click zooms in at the pointer and
        // ctrl+alt+shift+click zooms out; the click goes no further.
        if((type === MouseEventType.MOUSE_CLICK) && ctrlKey && altKey)
        {
            this.zoomActiveRoomFromClick(canvasId, canvas, x, y, shiftKey);

            return;
        }

        const overlay = this.getRenderingCanvasOverlay(canvas);
        const sprite = this.getOverlayIconSprite(overlay, RoomEngine.OBJECT_ICON_SPRITE);

        if(sprite)
        {
            const rectangle = sprite.getLocalBounds();

            sprite.x = (x - (rectangle.width / 2));
            sprite.y = (y - (rectangle.height / 2));
        }

        if(type === MouseEventType.MOUSE_CLICK && this._areaSelectionManager.finishSelecting())
        {
            this._areaSelectionManager.finishSelecting();
        }
        else
        {
            if(!this.handleRoomDragging(canvas, x, y, type, altKey, ctrlKey, shiftKey))
            {
                if(!canvas.handleMouseEvent(x, y, type, altKey, ctrlKey, shiftKey, buttonDown))
                {
                    let eventType: string = null;

                    if(type === MouseEventType.MOUSE_CLICK)
                    {
                        GetEventDispatcher().dispatchEvent(new RoomEngineObjectEvent(RoomEngineObjectEvent.DESELECTED, this._activeRoomId, -1, RoomObjectCategory.MINIMUM));

                        eventType = RoomObjectMouseEvent.CLICK;
                    }
                    else
                    {
                        if(type === MouseEventType.MOUSE_MOVE) eventType = RoomObjectMouseEvent.MOUSE_MOVE;

                        else if(type === MouseEventType.MOUSE_DOWN) eventType = RoomObjectMouseEvent.MOUSE_DOWN;

                        else if(type === MouseEventType.MOUSE_DOWN_LONG) eventType = RoomObjectMouseEvent.MOUSE_DOWN_LONG;

                        else if(type === MouseEventType.MOUSE_UP) eventType = RoomObjectMouseEvent.MOUSE_UP;
                    }

                    this._roomObjectEventHandler.handleRoomObjectEvent(new RoomObjectMouseEvent(eventType, this.getRoomObject(this._activeRoomId, RoomEngine.ROOM_OBJECT_ID, RoomObjectCategory.ROOM), null, altKey), this._activeRoomId);
                }
            }
        }

        this._activeRoomActiveCanvas = canvasId;
        this._activeRoomActiveCanvasMouseX = x;
        this._activeRoomActiveCanvasMouseY = y;
    }

    /**
     * AIR doubles the canvas scale (below 1x it goes straight to 1x) or halves it with
     * shift. The step is handed to the client as a zoom level so it switches the room
     * geometry the same way its zoom buttons do.
     */
    private zoomActiveRoomFromClick(canvasId: number, canvas: IRoomRenderingCanvas, x: number, y: number, zoomOut: boolean): void
    {
        if(!GetConfiguration().getValue('room.zoom.enabled', true)) return;

        if(!this.prepareCinematicManualZoom(this._activeRoomId)) return;

        const geometry = this.getRoomInstanceGeometry(this._activeRoomId, canvasId);
        const geometryRatio = (geometry && (geometry.scale > 0)) ? (geometry.scale / RoomGeometry.SCALE_ZOOMED_IN) : 1;
        const scale = (canvas.scale * geometryRatio);
        const level = ((scale < 1) ? 0 : (Math.round(Math.log2(scale)) + 1));
        const nextLevel = (zoomOut ? Math.max(0, (level - 1)) : ((level < 1) ? 1 : (level + 1)));

        GetEventDispatcher().dispatchEvent(new RoomZoomEvent(this._activeRoomId, nextLevel, false, new Point(x, y)));
    }

    private handleRoomDragging(canvas: IRoomRenderingCanvas, x: number, y: number, type: string, altKey: boolean, ctrlKey: boolean, shiftKey: boolean): boolean
    {
        if(this._roomObjectEventHandler.getGameInputHandler(this._activeRoomId)) return false;

        if(this._cinematicControl.has(this._activeRoomId))
        {
            this._activeRoomIsDragged = false;
            this._activeRoomWasDragged = false;

            return false;
        }

        const selectedData = this.getSelectedRoomObjectData(this._activeRoomId);

        if(selectedData &&
            ((selectedData.operation === RoomObjectOperationType.OBJECT_PLACE) ||
            (selectedData.operation === RoomObjectOperationType.OBJECT_MOVE) ||
            (selectedData.operation === RoomObjectOperationType.OBJECT_MOVE_TO)))
        {
            this._activeRoomIsDragged = false;
            this._activeRoomWasDragged = false;
            this._activeRoomDragX = 0;
            this._activeRoomDragY = 0;

            return false;
        }

        if(this._areaSelectionManager.areaSelectionState === RoomAreaSelectionManager.SELECTING)
        {
            this._activeRoomIsDragged = false;
            this._activeRoomWasDragged = false;

            return false;
        };

        let offsetX = (x - this._activeRoomActiveCanvasMouseX);
        let offsetY = (y - this._activeRoomActiveCanvasMouseY);

        if(type === MouseEventType.MOUSE_DOWN)
        {
            // A press starts a new gesture. A drag whose release never reached the room
            // must not leave the room following the pointer or swallow the next click,
            // which a modifier press (no drag) would otherwise not reset.
            this._activeRoomIsDragged = false;
            this._activeRoomWasDragged = false;

            if(!altKey && !ctrlKey && !shiftKey && !this.isDecorating)
            {
                if(this._roomAllowsDragging)
                {
                    this._activeRoomIsDragged = true;
                    this._activeRoomWasDragged = false;
                    this._activeRoomDragStartX = this._activeRoomActiveCanvasMouseX;
                    this._activeRoomDragStartY = this._activeRoomActiveCanvasMouseY;
                }
            }
        }

        else if(type === MouseEventType.MOUSE_UP)
        {
            if(this._activeRoomIsDragged)
            {
                this._activeRoomIsDragged = false;

                if(this._activeRoomWasDragged)
                {
                    const instanceData = this.getRoomInstanceData(this._activeRoomId);

                    if(instanceData)
                    {
                        const camera = instanceData.roomCamera;

                        if(camera)
                        {
                            // The camera never follows a flipped room, so its
                            // location is left alone until the flip is undone.
                            if(this.useOffsetScrolling && !canvas.isFlipped)
                            {
                                if(!camera.isMoving)
                                {
                                    camera.centeredLocX = false;
                                    camera.centeredLocY = false;
                                }

                                camera.resetLocation(new Vector3d(-(canvas.screenOffsetX), -(canvas.screenOffsetY)));
                            }

                            if(this._roomDraggingAlwaysCenters) camera.reset();
                        }
                    }
                }
            }
        }

        else if(type === MouseEventType.MOUSE_MOVE)
        {
            if(this._activeRoomIsDragged)
            {
                if(!this._activeRoomWasDragged)
                {
                    offsetX = (x - this._activeRoomDragStartX);
                    offsetY = (y - this._activeRoomDragStartY);

                    if(((((offsetX <= -(RoomEngine.DRAG_THRESHOLD)) || (offsetX >= RoomEngine.DRAG_THRESHOLD)) || (offsetY <= -(RoomEngine.DRAG_THRESHOLD))) || (offsetY >= RoomEngine.DRAG_THRESHOLD)))
                    {
                        this._activeRoomWasDragged = true;
                    }

                    offsetX = 0;
                    offsetY = 0;
                }

                if(((!(offsetX == 0)) || (!(offsetY == 0))))
                {
                    this._activeRoomDragX += offsetX;
                    this._activeRoomDragY += offsetY;

                    this._activeRoomWasDragged = true;
                }
            }
        }

        else if((type === MouseEventType.MOUSE_CLICK) || (type === MouseEventType.DOUBLE_CLICK))
        {
            this._activeRoomIsDragged = false;

            if(this._activeRoomWasDragged)
            {
                this._activeRoomWasDragged = false;

                return true;
            }
        }

        return false;
    }

    public updateMousePointer(type: string, objectId: number, objectType: string): void
    {
        const category = this.getRoomObjectCategoryForType(objectType);

        switch(type)
        {
            case RoomObjectFurnitureActionEvent.MOUSE_BUTTON:
                this.setMouseButton(this._activeRoomId, category, objectId);
                return;
            default:
                this.setMouseDefault(this._activeRoomId, category, objectId);
                return;
        }
    }

    private setMouseButton(roomId: number, category: number, objectId: number): void
    {
        const session = this._roomSessionManager.getSession(roomId);

        if(!session) return;

        if(((category !== RoomObjectCategory.FLOOR) && (category !== RoomObjectCategory.WALL)) || ((session.controllerLevel >= RoomControllerLevel.GUEST)))
        {
            const instanceData = this.getRoomInstanceData(roomId);

            if(instanceData)
            {
                if(instanceData.addButtonMouseCursorOwner((category + '_' + objectId))) this._mouseCursorUpdate = true;
            }
        }
    }

    private setMouseDefault(roomId: number, category: number, objectId: number): void
    {
        const instanceData = this.getRoomInstanceData(roomId);

        if(instanceData)
        {
            if(instanceData.removeButtonMouseCursorOwner((category + '_' + objectId))) this._mouseCursorUpdate = true;
        }
    }

    public processRoomObjectOperation(objectId: number, category: number, operation: string): boolean
    {
        if(!this._roomObjectEventHandler) return false;

        return this._roomObjectEventHandler.modifyRoomObject(this._activeRoomId, objectId, category, operation);
    }

    public rotateActiveObjectPreview(positive: boolean): boolean
    {
        if(!this._roomObjectEventHandler) return false;

        return this._roomObjectEventHandler.rotateActiveObjectPreview(this._activeRoomId, positive);
    }

    public modifyRoomObjectDataWithMap(objectId: number, category: number, operation: string, data: Map<string, string>): boolean
    {
        if(!this._roomObjectEventHandler) return false;

        if(category !== RoomObjectCategory.FLOOR) return;

        this._roomObjectEventHandler.modifyRoomObjectDataWithMap(this._activeRoomId, objectId, category, operation, data);
    }

    public modifyRoomObjectData(objectId: number, category: number, colorHex: string, data: string): boolean
    {
        if(!this._roomObjectEventHandler) return false;

        if(category !== RoomObjectCategory.WALL) return;

        this._roomObjectEventHandler.modifyWallItemData(this._activeRoomId, objectId, colorHex, data);
    }

    private processRoomObjectEvent(event: RoomObjectEvent): void
    {
        if(!this._roomObjectEventHandler) return;

        const roomIdString = this.getRoomObjectRoomId(event.object);

        if(!roomIdString) return;

        const roomId = this.getRoomIdFromString(roomIdString);

        this._roomObjectEventHandler.handleRoomObjectEvent(event, roomId);
    }

    public processRoomObjectPlacement(placementSource: string, id: number, category: number, typeId: number, extra: string = null, stuffData: IObjectData = null, state: number = -1, frameNumber: number = -1, posture: string = null): boolean
    {
        const roomInstance = this.getRoomInstance(this._activeRoomId);

        if(!roomInstance || (roomInstance.model.getValue<number>(RoomVariableEnum.ROOM_IS_PUBLIC) !== 0)) return false;

        if(!this._roomObjectEventHandler) return false;

        return this._roomObjectEventHandler.processRoomObjectPlacement(placementSource, this._activeRoomId, id, category, typeId, extra, stuffData, state, frameNumber, posture);
    }

    public setRoomObjectVariableFxPile(roomId: number, objectId: number, category: number, pile: IRoomObjectVariableFxPile | null): boolean
    {
        const visualization = this.getRoomObject(roomId, objectId, category)?.visualization as unknown as Partial<IRoomObjectVariableFxPileHolder>;

        if(!visualization?.setVariableFxPile) return false;

        visualization.setVariableFxPile(pile);

        return true;
    }

    public getRoomObjectScreenLocation(roomId: number, objectId: number, objectType: number, canvasId: number = -1): Point
    {
        const roomObject = this.getRoomObject(roomId, objectId, objectType);

        return roomObject ? this.getRoomLocationScreenPoint(roomId, roomObject.getLocation(), canvasId) : null;
    }

    public getRoomLocationScreenPoint(roomId: number, location: IVector3D, canvasId: number = -1): Point
    {
        if(canvasId == -1) canvasId = this._activeRoomActiveCanvas;

        const screenPoint = this.getRoomInstanceGeometry(roomId, canvasId)?.getScreenPoint(location);

        if(!screenPoint) return null;

        const renderingCanvas = this.getRoomInstanceRenderingCanvas(roomId, canvasId);

        if(!renderingCanvas) return null;

        // A flipped canvas projects through the negative scale and size.
        const scale = this.getCanvasTransformScale(renderingCanvas);
        const canvasWidth = (renderingCanvas.isFlipped ? -renderingCanvas.width : renderingCanvas.width);
        const canvasHeight = (renderingCanvas.isFlipped ? -renderingCanvas.height : renderingCanvas.height);

        screenPoint.x = (screenPoint.x * scale);
        screenPoint.y = (screenPoint.y * scale);

        screenPoint.x += ((canvasWidth / 2) + renderingCanvas.screenOffsetX);
        screenPoint.y += ((canvasHeight / 2) + renderingCanvas.screenOffsetY);

        return screenPoint;
    }

    public selectRoomObject(roomId: number, objectId: number, objectCategory: number): void
    {
        if(!this._roomObjectEventHandler) return;

        this._roomObjectEventHandler.setSelectedObject(roomId, objectId, objectCategory);
    }

    public setSelectedAvatar(roomId: number, objectId: number): void
    {
        if(!this._roomObjectEventHandler) return;

        this._roomObjectEventHandler.setSelectedAvatar(roomId, objectId, true);
    }

    public clearSelectedAvatar(roomId: number): void
    {
        if(!this._roomObjectEventHandler) return;

        this._roomObjectEventHandler.clearSelectedAvatar(roomId);
    }

    public cancelRoomObjectInsert(): void
    {
        if(!this._roomObjectEventHandler) return;

        this._roomObjectEventHandler.cancelRoomObjectInsert(this._activeRoomId);
    }

    private addOverlayIconSprite(container: Container, label: string, texture: Texture, scale: number = 1): Sprite
    {
        if(!container || !texture) return;

        let sprite = this.getOverlayIconSprite(container, label);

        if(sprite) return null;

        sprite = new Sprite(texture);

        sprite.label = label;

        sprite.scale.set(scale);

        container.addChild(sprite);

        return sprite;
    }

    public onRoomContentLoaded(id: number, assetName: string, success: boolean): void
    {
        if(id === -1) return;

        this._thumbnailObjectIdBank.freeNumber((id - 1));

        const listeners = this._thumbnailCallbacks.get(assetName);

        if(listeners)
        {
            this._thumbnailCallbacks.delete(assetName);

            const image = this._roomContentLoader.getImage(assetName);

            if(image)
            {
                for(const listener of listeners)
                {
                    if(!listener) continue;

                    listener.imageReady(new ImageResult(id, null, image));
                }
            }
        }
    }

    public setObjectMoverIconSprite(objectId: number, category: number, isExistingObject: boolean, instanceData: string = null, stuffData: IObjectData = null, state: number = -1, frameNumber: number = -1, posture: string = null): void
    {
        let type: string = null;
        let colorIndex = 0;
        let imageResult: IImageResult = null;
        const scale = 1;

        if(isExistingObject)
        {
            imageResult = this.getRoomObjectImageUncached(this._activeRoomId, objectId, category, new Vector3d(), 1, null);
        }
        else
        {
            if(category === RoomObjectCategory.FLOOR)
            {
                type = this._roomContentLoader.getFurnitureFloorNameForTypeId(objectId);
                colorIndex = this._roomContentLoader.getFurnitureFloorColorIndex(objectId);
            }

            else if(category === RoomObjectCategory.WALL)
            {
                type = this._roomContentLoader.getFurnitureWallNameForTypeId(objectId, instanceData);
                colorIndex = this._roomContentLoader.getFurnitureWallColorIndex(objectId);
            }

            if(category === RoomObjectCategory.UNIT)
            {
                type = RoomObjectUserType.getTypeString(objectId);

                if(type === 'pet')
                {
                    type = this.getPetType(instanceData);

                    const petFigureData = new PetFigureData(instanceData);

                    imageResult = this.getRoomObjectPetImageUncached(petFigureData.typeId, petFigureData.paletteId, petFigureData.color, new Vector3d(180), 64, null, true, 0, petFigureData.customParts, posture);
                }
                else
                {
                    imageResult = this.getGenericRoomObjectImageUncached(type, instanceData, new Vector3d(180), 64, null, 0, null, stuffData, state, frameNumber, posture);
                }
            }
            else
            {
                imageResult = this.getGenericRoomObjectImageUncached(type, colorIndex.toString(), new Vector3d(), 1, null, 0, instanceData, stuffData, state, frameNumber, posture);
            }
        }

        if(!imageResult || !imageResult.data) return;

        const canvas = this.getActiveRoomInstanceRenderingCanvas();

        if(!canvas) return;

        const overlay = this.getRenderingCanvasOverlay(canvas);

        this.removeOverlayIconSprite(overlay, RoomEngine.OBJECT_ICON_SPRITE);

        const iconSprite = this.addOverlayIconSprite(overlay, RoomEngine.OBJECT_ICON_SPRITE, imageResult.data, scale);

        if(iconSprite)
        {
            iconSprite.x = (this._activeRoomActiveCanvasMouseX - (imageResult.data.width / 2));
            iconSprite.y = (this._activeRoomActiveCanvasMouseY - (imageResult.data.height / 2));
        }
    }

    private resolveRoomObjectImageParams(roomId: number, objectId: number, category: number): { id: number; type: string; color: string; extras: string; data: IObjectData }
    {
        let id = -1;
        let type: string = null;
        let data: IObjectData = null;
        let color = '';
        let extras: string = null;

        const roomIdString = this.getRoomId(roomId);
        const roomInstance = this._roomManager.getRoomInstance(roomIdString);

        if(roomInstance)
        {
            const roomObject = roomInstance.getRoomObject(objectId, category);

            if(roomObject && roomObject.model)
            {
                id = roomObject.id;
                type = roomObject.type;

                switch(category)
                {
                    case RoomObjectCategory.FLOOR:
                    case RoomObjectCategory.WALL: {
                        color = (roomObject.model.getValue<number>(RoomObjectVariable.FURNITURE_COLOR).toString());
                        extras = roomObject.model.getValue<string>(RoomObjectVariable.FURNITURE_EXTRAS);

                        const dataFormat = roomObject.model.getValue<number>(RoomObjectVariable.FURNITURE_DATA_FORMAT);

                        if(dataFormat !== LegacyDataType.FORMAT_KEY)
                        {
                            data = ObjectDataFactory.getData(dataFormat);

                            data.initializeFromRoomObjectModel(roomObject.model);
                        }

                        break;
                    }
                    case RoomObjectCategory.UNIT:
                        color = roomObject.model.getValue<string>(RoomObjectVariable.FIGURE);
                        break;
                }
            }
        }

        return { id, type, color, extras, data };
    }

    public getRoomObjectImage(roomId: number, objectId: number, category: number, direction: IVector3D, scale: number, listener: IGetImageListener, bgColor: number = 0): IImageResult
    {
        if(!this._roomManager) return null;

        const { id, type, color, extras, data } = this.resolveRoomObjectImageParams(roomId, objectId, category);

        return this.getGenericRoomObjectImage(type, color, direction, scale, listener, bgColor, extras, data, -1, -1, null, id);
    }

    /** Same resolution as `getRoomObjectImage`, but never reads or writes the shared image cache - used for the mover icon, whose sprite outlives an eviction. */
    private getRoomObjectImageUncached(roomId: number, objectId: number, category: number, direction: IVector3D, scale: number, listener: IGetImageListener, bgColor: number = 0): IImageResult
    {
        if(!this._roomManager) return null;

        const { id, type, color, extras, data } = this.resolveRoomObjectImageParams(roomId, objectId, category);

        return this.getGenericRoomObjectImageUncached(type, color, direction, scale, listener, bgColor, extras, data, -1, -1, null, id);
    }

    public getFurnitureFloorIconUrl(typeId: number): string
    {
        const type = this._roomContentLoader.getFurnitureFloorNameForTypeId(typeId);
        const color = this._roomContentLoader.getFurnitureFloorColorIndex(typeId).toString();

        return this._roomContentLoader.getAssetIconUrl(type, color);
    }

    public getFurnitureFloorIcon(typeId: number, listener: IGetImageListener, extras: string = null, objectData: IObjectData = null): IImageResult
    {
        return this.getFurnitureFloorImage(typeId, new Vector3d(), 1, listener, 0, extras, -1, -1, objectData);
    }

    public getFurnitureWallIconUrl(typeId: number, extra: string = null): string
    {
        const type: string = this._roomContentLoader.getFurnitureWallNameForTypeId(typeId, extra);
        const color = this._roomContentLoader.getFurnitureWallColorIndex(typeId).toString();

        return this._roomContentLoader.getAssetIconUrl(type, color);
    }

    public getFurnitureWallIcon(typeId: number, listener: IGetImageListener, extras: string = null): IImageResult
    {
        return this.getFurnitureWallImage(typeId, new Vector3d(), 1, listener, 0, extras);
    }

    public getFurnitureFloorImage(typeId: number, direction: IVector3D, scale: number, listener: IGetImageListener, bgColor: number = 0, extras: string = null, state: number = -1, frameCount: number = -1, objectData: IObjectData = null): IImageResult
    {
        const type: string = this._roomContentLoader.getFurnitureFloorNameForTypeId(typeId);
        const color = this._roomContentLoader.getFurnitureFloorColorIndex(typeId).toString();

        if((scale === 1) && listener)
        {
            return this.getGenericRoomObjectThumbnail(type, color, listener, extras, objectData);
        }

        return this.getGenericRoomObjectImage(type, color, direction, scale, listener, bgColor, extras, objectData, state, frameCount);
    }

    public getFurnitureWallImage(typeId: number, direction: IVector3D, scale: number, listener: IGetImageListener, bgColor: number = 0, extras: string = null, state: number = -1, frameCount: number = -1): IImageResult
    {
        const type: string = this._roomContentLoader.getFurnitureWallNameForTypeId(typeId);
        const color = this._roomContentLoader.getFurnitureWallColorIndex(typeId).toString();

        if((scale === 1) && listener)
        {
            return this.getGenericRoomObjectThumbnail(type, color, listener, extras, null);
        }

        return this.getGenericRoomObjectImage(type, color, direction, scale, listener, bgColor, extras, null, state, frameCount);
    }

    private resolvePetImageParams(typeId: number, paletteId: number, color: number, headOnly: boolean, customParts: IPetCustomPart[]): { type: string; value: string }
    {
        let value = ((((typeId + ' ') + paletteId) + ' ') + color.toString(16));

        if(headOnly) value = (value + (' ' + 'head'));

        if(customParts)
        {
            value = (value + (' ' + customParts.length));

            for(const customPart of customParts)
            {
                value = (value + (((((' ' + customPart.layerId) + ' ') + customPart.partId) + ' ') + customPart.paletteId));
            }
        }

        const type = this._roomContentLoader.getPetNameForType(typeId);

        return { type, value };
    }

    public getRoomObjectPetImage(typeId: number, paletteId: number, color: number, direction: IVector3D, scale: number, listener: IGetImageListener, headOnly: boolean = false, bgColor: number = 0, customParts: IPetCustomPart[] = null, posture: string = null): IImageResult
    {
        const { type, value } = this.resolvePetImageParams(typeId, paletteId, color, headOnly, customParts);

        return this.getGenericRoomObjectImage(type, value, direction, scale, listener, bgColor, null, null, -1, -1, posture);
    }

    /** Same resolution as `getRoomObjectPetImage`, but never reads or writes the shared image cache - used for the mover icon. */
    private getRoomObjectPetImageUncached(typeId: number, paletteId: number, color: number, direction: IVector3D, scale: number, listener: IGetImageListener, headOnly: boolean = false, bgColor: number = 0, customParts: IPetCustomPart[] = null, posture: string = null): IImageResult
    {
        const { type, value } = this.resolvePetImageParams(typeId, paletteId, color, headOnly, customParts);

        return this.getGenericRoomObjectImageUncached(type, value, direction, scale, listener, bgColor, null, null, -1, -1, posture);
    }

    /**
     * Renders (or reuses) the image of a room object built from raw parameters.
     * The returned texture is owned by the internal image cache: consumers that
     * need to keep it beyond the current callback should extract via `getImage()`
     * rather than holding onto `data`.
     */
    public getGenericRoomObjectImage(type: string, value: string, direction: IVector3D, scale: number, listener: IGetImageListener, bgColor: number = 0, extras: string = null, objectData: IObjectData = null, state: number = -1, frameCount: number = -1, posture: string = null, originalId: number = -1): IImageResult
    {
        return this.renderRoomObjectImage(type, value, direction, scale, listener, bgColor, extras, objectData, state, frameCount, posture, originalId, true);
    }

    /** Same render as `getGenericRoomObjectImage`, but never reads or writes the shared image cache - used for the mover icon, whose sprite outlives an eviction. */
    private getGenericRoomObjectImageUncached(type: string, value: string, direction: IVector3D, scale: number, listener: IGetImageListener, bgColor: number = 0, extras: string = null, objectData: IObjectData = null, state: number = -1, frameCount: number = -1, posture: string = null, originalId: number = -1): IImageResult
    {
        return this.renderRoomObjectImage(type, value, direction, scale, listener, bgColor, extras, objectData, state, frameCount, posture, originalId, false);
    }

    /**
     * Shared implementation behind `getGenericRoomObjectImage` and its uncached
     * counterpart. `useCache` gates both the lookup and the store; a non-legacy
     * `objectData` payload (one `getLegacyString()` cannot represent uniquely)
     * also forces the uncached path regardless of `useCache`.
     */
    private renderRoomObjectImage(type: string, value: string, direction: IVector3D, scale: number, listener: IGetImageListener, bgColor: number, extras: string, objectData: IObjectData, state: number, frameCount: number, posture: string, originalId: number, useCache: boolean): IImageResult
    {
        if(!this._roomManager) return null;

        const imageResult = new ImageResult();

        imageResult.id = -1;

        if(!type) return imageResult;

        const imageKey = buildRoomObjectImageKey(type, value, direction, scale, extras, objectData, state, frameCount, posture);
        const cacheable = useCache && (!objectData || objectData instanceof LegacyDataType);
        const cached = cacheable ? this._imageCache.get(imageKey) : undefined;

        if(cached) return new SharedImageResult(cached);

        let roomInstance = this._roomManager.getRoomInstance(RoomEngine.TEMPORARY_ROOM);

        if(!roomInstance)
        {
            roomInstance = this._roomManager.createRoomInstance(RoomEngine.TEMPORARY_ROOM);

            if(!roomInstance) return imageResult;
        }

        let objectId = this._imageObjectIdBank.reserveNumber();
        const objectCategory = this.getRoomObjectCategoryForType(type);

        if(objectId < 0) return imageResult;

        objectId++;

        const roomObject = (roomInstance.createRoomObjectAndInitalize(objectId, type, objectCategory) as IRoomObjectController);

        if(!roomObject || !roomObject.model || !roomObject.logic) return imageResult;

        const model = roomObject.model;

        switch(objectCategory)
        {
            case RoomObjectCategory.FLOOR:
            case RoomObjectCategory.WALL:
                model.setValue(RoomObjectVariable.FURNITURE_COLOR, parseInt(value));
                model.setValue(RoomObjectVariable.FURNITURE_EXTRAS, extras);
                break;
            case RoomObjectCategory.UNIT:
                if((type === RoomObjectUserType.USER) || (type === RoomObjectUserType.BOT) || (type === RoomObjectUserType.RENTABLE_BOT) || (type === RoomObjectUserType.PET))
                {
                    model.setValue(RoomObjectVariable.FIGURE, value);
                }
                else
                {
                    const figureData = new PetFigureData(value);

                    model.setValue(RoomObjectVariable.PET_PALETTE_INDEX, figureData.paletteId);
                    model.setValue(RoomObjectVariable.PET_COLOR, figureData.color);

                    if(figureData.headOnly) model.setValue(RoomObjectVariable.PET_HEAD_ONLY, 1);

                    if(figureData.hasCustomParts)
                    {
                        model.setValue(RoomObjectVariable.PET_CUSTOM_LAYER_IDS, figureData.customLayerIds);
                        model.setValue(RoomObjectVariable.PET_CUSTOM_PARTS_IDS, figureData.customPartIds);
                        model.setValue(RoomObjectVariable.PET_CUSTOM_PALETTE_IDS, figureData.customPaletteIds);
                    }

                    if(posture) model.setValue(RoomObjectVariable.FIGURE_POSTURE, posture);
                }
                break;
            case RoomObjectCategory.ROOM:
                break;
        }

        roomObject.setDirection(direction);

        const visualization = roomObject.visualization;

        if(!visualization)
        {
            roomInstance.removeRoomObject(objectId, objectCategory);

            return imageResult;
        }

        if((state > -1) || objectData)
        {
            if(objectData && (objectData.getLegacyString() !== ''))
            {
                roomObject.logic.processUpdateMessage(new ObjectDataUpdateMessage(parseInt(objectData.getLegacyString()), objectData));
            }
            else
            {
                roomObject.logic.processUpdateMessage(new ObjectDataUpdateMessage(state, objectData));
            }
        }

        const geometry = new RoomGeometry(scale, new Vector3d(-135, 30, 0), new Vector3d(11, 11, 5));

        visualization.update(geometry, 0, true, false);

        if(frameCount > 0)
        {
            let i = 0;

            while(i < frameCount)
            {
                visualization.update(geometry, 0, true, false);

                i++;
            }
        }

        const texture = visualization.getImage();

        imageResult.data = texture;
        imageResult.id = objectId;

        if(!this.isRoomContentTypeLoaded(type) && listener)
        {
            let imageListeners = this._imageCallbacks.get(objectId.toString());

            if(!imageListeners)
            {
                imageListeners = [];

                this._imageCallbacks.set(objectId.toString(), imageListeners);
            }

            imageListeners.push(listener);

            model.setValue(RoomObjectVariable.IMAGE_QUERY_SCALE, scale);
            model.setValue(RoomObjectVariable.IMAGE_QUERY_KEY, cacheable ? imageKey : null);

            geometry.dispose();

            return imageResult;
        }

        roomInstance.removeRoomObject(objectId, objectCategory);

        this._imageObjectIdBank.freeNumber((objectId - 1));

        geometry.dispose();

        if(!texture)
        {
            imageResult.id = 0;

            return imageResult;
        }

        if(cacheable) return new SharedImageResult(this._imageCache.set(imageKey, texture));

        return imageResult;
    }

    /**
     * Drops cached room-object images. Call it after an asset or furnidata change
     * that alters how a type renders. Textures handed out by the image API are
     * owned by this cache and destroyed here. With `type`, only that type's
     * entries are dropped; omitted, the whole cache is cleared.
     */
    public clearRoomObjectImageCache(type?: string): void
    {
        if(type) this._imageCache.clearByType(type);
        else this._imageCache.clear();
    }

    public getGenericRoomObjectThumbnail(type: string, param: string, listener: IGetImageListener, extraData: string = null, stuffData: IObjectData = null): IImageResult
    {
        if(!this._roomManager) return null;

        const imageResult = new ImageResult();

        imageResult.id = -1;

        if(!type) return imageResult;

        let roomInstance = this._roomManager.getRoomInstance(RoomEngine.TEMPORARY_ROOM);

        if(!roomInstance)
        {
            roomInstance = this._roomManager.createRoomInstance(RoomEngine.TEMPORARY_ROOM);

            if(!roomInstance) return imageResult;
        }

        let objectId = this._thumbnailObjectIdBank.reserveNumber();
        const objectCategory = this.getRoomObjectCategoryForType(type);

        if(objectId < 0) return imageResult;

        objectId++;

        imageResult.id = objectId;
        imageResult.data = null;
        imageResult.image = null;

        const assetName = [type, param].join('_');

        const asset = this._roomContentLoader.getImage(assetName);

        if(!asset && listener)
        {
            let contentListeners = this._thumbnailCallbacks.get(assetName);

            if(!contentListeners)
            {
                contentListeners = [];

                this._thumbnailCallbacks.set(assetName, contentListeners);

                this._roomContentLoader.downloadImage(objectId, type, param, null);
            }

            contentListeners.push(listener);
        }
        else
        {
            if(asset)
            {
                imageResult.image = asset;
            }

            this._thumbnailObjectIdBank.freeNumber((objectId - 1));

            imageResult.id = 0;
        }

        return imageResult;
    }

    public initalizeTemporaryObjectsByType(type: string, contentLoaded: boolean): void
    {
        const roomInstance = this._roomManager.getRoomInstance(RoomEngine.TEMPORARY_ROOM);

        if(!roomInstance) return;

        const objectCategory = this._roomContentLoader.getCategoryForType(type);
        const objectManager = roomInstance.getManager(objectCategory);

        let geometry: RoomGeometry = null;
        let scale = 0;

        if(objectManager && objectManager.objects.length)
        {
            for(const roomObject of objectManager.objects.getValues())
            {
                if(roomObject && roomObject.model && (roomObject.type === type))
                {
                    const objectId = roomObject.id;
                    const visualization = roomObject.visualization;

                    let texture: Texture = null;

                    if(visualization)
                    {
                        const imageScale = roomObject.model.getValue<number>(RoomObjectVariable.IMAGE_QUERY_SCALE);

                        if(geometry && (scale !== imageScale))
                        {
                            geometry.dispose();

                            geometry = null;
                        }

                        if(!geometry)
                        {
                            scale = imageScale;

                            geometry = new RoomGeometry(imageScale, new Vector3d(-135, 30, 0), new Vector3d(11, 11, 5));
                        }

                        visualization.update(geometry, 0, true, false);

                        texture = visualization.image;
                    }

                    const imageKey = roomObject.model.getValue<string>(RoomObjectVariable.IMAGE_QUERY_KEY);

                    roomInstance.removeRoomObject(objectId, objectCategory);

                    this._imageObjectIdBank.freeNumber((objectId - 1));

                    const imageListeners = this._imageCallbacks.get(objectId.toString());

                    if(imageListeners)
                    {
                        this._imageCallbacks.delete(objectId.toString());

                        if(texture)
                        {
                            let entry = (contentLoaded && imageKey) ? this._imageCache.get(imageKey) : null;

                            if(entry)
                            {
                                if((texture !== entry.texture) && !(texture as unknown as DisposableTexture).destroyed) texture.destroy(true);
                            }
                            else if(contentLoaded && imageKey)
                            {
                                entry = this._imageCache.set(imageKey, texture);
                            }

                            for(const imageListener of imageListeners)
                            {
                                if(!imageListener) continue;

                                imageListener.imageReady(entry ? new SharedImageResult(entry, objectId) : new ImageResult(objectId, texture));
                            }
                        }
                        else
                        {
                            for(const imageListener of imageListeners)
                            {
                                if(!imageListener) continue;

                                imageListener.imageFailed(objectId);
                            }
                        }
                    }
                }
            }
        }

        if(geometry) geometry.dispose();
    }

    public setObjectMoverIconSpriteVisible(visible: boolean): void
    {
        const canvas = this.getActiveRoomInstanceRenderingCanvas();

        if(!canvas) return;

        const overlay = this.getRenderingCanvasOverlay(canvas);
        const sprite = this.getOverlayIconSprite(overlay, RoomEngine.OBJECT_ICON_SPRITE);

        if(sprite)
        {
            sprite.visible = visible;
        }
    }

    public removeObjectMoverIconSprite(): void
    {
        const canvas = this.getActiveRoomInstanceRenderingCanvas();

        if(!canvas) return;

        const overlayContainer = this.getRenderingCanvasOverlay(canvas);

        this.removeOverlayIconSprite(overlayContainer, RoomEngine.OBJECT_ICON_SPRITE);
    }

    private getRenderingCanvasOverlay(canvas: IRoomRenderingCanvas): Container
    {
        if(!canvas) return null;

        const displayObject = canvas.master;

        if(!displayObject) return null;

        return displayObject.getChildByLabel(RoomEngine.OVERLAY) ?? null;
    }

    private removeOverlayIconSprite(container: Container, label: string): boolean
    {
        if(!container) return false;

        let index = (container.children.length - 1);

        while(index >= 0)
        {
            const child = (container.getChildAt(index));

            if(child)
            {
                if(child.label === label)
                {
                    container.removeChildAt(index);

                    if(child.children.length)
                    {
                        const firstChild = (child.getChildAt(0));

                        firstChild.parent.removeChild(firstChild);

                        firstChild.destroy();
                    }

                    // The icon sprite owns the render texture it was handed by getRoomObjectImage.
                    child.destroy({ texture: true, textureSource: true });

                    return true;
                }
            }

            index--;
        }

        return false;
    }

    private getOverlayIconSprite(container: Container, label: string): Sprite
    {
        if(!container) return null;

        let index = (container.children.length - 1);

        while(index >= 0)
        {
            const child = (container.getChildAt(index));

            if(child)
            {
                if(child.label === label) return (child as Sprite);
            }

            index--;
        }

        return null;
    }

    public getRoomObjects(roomId: number, category: number): IRoomObject[]
    {
        const roomIdString = this.getRoomId(roomId);
        const roomInstance = this._roomManager.getRoomInstance(roomIdString);


        if(roomInstance) return roomInstance.getRoomObjectsForCategory(category);

        return [];
    }

    protected addObjectToTileMap(roomId: number, roomObject: IRoomObject): void
    {
        const tileObjectMap = this.getRoomInstanceData(roomId).tileObjectMap;

        if(tileObjectMap) tileObjectMap.addRoomObject(roomObject);
    }

    public refreshTileObjectMap(roomId: number, reason: string): void
    {
        const tileObjectMap = this.getRoomInstanceData(roomId).tileObjectMap;

        if(tileObjectMap) tileObjectMap.populate(this.getRoomObjects(roomId, RoomObjectCategory.FLOOR));
    }

    public createTextureFromRoom(roomId: number, canvasId: number = -1, bounds: Rectangle = null): Texture
    {
        GetAvatarRenderManager().flushCompositions();

        let canvas: IRoomRenderingCanvas = null;

        if(canvasId > -1)
        {
            canvas = this.getRoomInstanceRenderingCanvas(this._activeRoomId, canvasId);
        }
        else
        {
            canvas = this.getActiveRoomInstanceRenderingCanvas();
        }

        let texture: Texture = null;

        if(bounds)
        {
            texture = TextureUtils.generateTexture({
                target: canvas.master,
                frame: bounds,
                resolution: 1
            });
        }
        else
        {
            texture = canvas.getDisplayAsTexture();
        }

        return texture;
    }

    public async saveTextureAsScreenshot(texture: RenderTexture, saveAsThumbnail: boolean = false): Promise<void>
    {
        let composer: RenderRoomMessageComposer = null;

        if(saveAsThumbnail) composer = new RenderRoomThumbnailMessageComposer();
        else composer = new RenderRoomMessageComposer();

        await composer.assignBitmap(texture);

        GetCommunication().connection.send(composer);
    }

    public saveBase64AsScreenshot(base64: string, saveAsThumbnail: boolean = false): void
    {
        let composer: RenderRoomMessageComposer = null;

        if(saveAsThumbnail) composer = new RenderRoomThumbnailMessageComposer();
        else composer = new RenderRoomMessageComposer();

        composer.assignBase64(base64);

        GetCommunication().connection.send(composer);
    }

    public objectsInitialized(roomIdString: string): void
    {
        const roomId = this.getRoomIdFromString(roomIdString);

        GetEventDispatcher().dispatchEvent(new RoomEngineEvent(RoomEngineEvent.OBJECTS_INITIALIZED, roomId));
    }

    public getRoomId(id: number): string
    {
        return (id.toString());
    }

    private getRoomIdFromString(roomId: string): number
    {
        if(!roomId) return -1;

        const split = roomId.split('_');

        if(split.length <= 0) return -1;

        return (parseInt(split[0]) || 0);
    }

    private getRoomObjectRoomId(object: IRoomObject): string
    {
        if(!object || !object.model) return null;

        return (object.model.getValue<string>(RoomObjectVariable.OBJECT_ROOM_ID));
    }

    private getRoomObjectAdUrl(type: string): string
    {
        return this._roomContentLoader.getRoomObjectAdUrl(type);
    }

    public getPetTypeId(figure: string): number
    {
        let type = -1;

        if(figure)
        {
            const parts = figure.split(' ');

            if(parts.length > 1) type = parseInt(parts[0]);
        }

        return type;
    }

    private getPetType(type: string): string
    {
        if(!type) return null;

        const parts = type.split(' ');

        if(parts.length > 1)
        {
            const typeId = parseInt(parts[0]);

            return this._roomContentLoader.getPetNameForType(typeId);
        }

        return null;
    }

    public isRoomContentTypeLoaded(name: string): boolean
    {
        return !!this._roomContentLoader.getCollection(name);
    }

    public getPetColorResult(petIndex: number, paletteIndex: number): IPetColorResult
    {
        return this._roomContentLoader.getPetColorResult(petIndex, paletteIndex);
    }

    public getPetColorResultsForTag(petIndex: number, tagName: string): IPetColorResult[]
    {
        return this._roomContentLoader.getPetColorResultsForTag(petIndex, tagName);
    }

    public deleteRoomObject(objectId: number, objectCategory: number): boolean
    {
        if(!this._roomObjectEventHandler || (objectCategory !== RoomObjectCategory.WALL)) return false;

        return this._roomObjectEventHandler.deleteWallItem(this._activeRoomId, objectId);
    }

    public get roomManager(): IRoomManager
    {
        return this._roomManager;
    }

    public set roomManager(manager: IRoomManager)
    {
        this._roomManager = manager;
    }

    public get areaSelectionManager(): IRoomAreaSelectionManager
    {
        return this._areaSelectionManager;
    }

    public get objectEventHandler(): RoomObjectEventHandler
    {
        return this._roomObjectEventHandler;
    }

    public get activeRoomId(): number
    {
        return this._activeRoomId;
    }

    public get isDecorating(): boolean
    {
        const session = this._roomSessionManager.getSession(this._activeRoomId);

        return (session && session.isDecorating) || false;
    }

    private get useOffsetScrolling(): boolean
    {
        return true;
    }

    public get selectedAvatarId(): number
    {
        if(!this._roomObjectEventHandler) return -1;

        return this._roomObjectEventHandler.selectedAvatarId;
    }

    public getRoomObjectCount(roomId: number, categoryId: number): number
    {
        if(this._roomManager == null) return 0;

        return this._roomManager.getRoomInstance(roomId.toString()).getRoomObjectsForCategory(categoryId).length;
    }

    public get moveBlocked(): boolean
    {
        if(this._cinematicControl.get(this._activeRoomId)?.allowWalk === false) return true;

        return this._moveBlocked;
    }

    public set moveBlocked(flag: boolean)
    {
        this._moveBlocked = flag;
    }

    public get tileClickHandler(): ((roomId: number, x: number, y: number) => boolean) | null
    {
        return this._tileClickHandler;
    }

    public set tileClickHandler(handler: ((roomId: number, x: number, y: number) => boolean) | null)
    {
        this._tileClickHandler = handler;
    }

    public isAreaSelectionMode(): boolean
    {
        return this._areaSelectionManager.areaSelectionState !== RoomAreaSelectionManager.NOT_ACTIVE;
    }

    public whereYouClickIsWhereYouGo(): boolean
    {
        return !this.isAreaSelectionMode();
    }
}
