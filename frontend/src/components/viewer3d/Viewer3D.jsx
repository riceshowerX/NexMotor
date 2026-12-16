/**
 * components/viewer3d/Viewer3D.jsx
 * 3D 查看器：Canvas + OrbitControls + ContactShadows
 *
 * 关键改动：
 * - 先探测 WebGL 支持，不支持时给出可读的降级页（原实现直接白屏崩溃）；
 * - Canvas 外层加局部 ErrorBoundary，渲染异常不再拖垮整个应用；
 * - frameloop 改为 always，避免 demand + damping 组合下拖拽结束后动画卡住。
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Canvas } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import { Alert, Button, Result, Space, Spin, Tag, Tooltip } from 'antd';
import {
  ArrowLeftOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  RotateLeftOutlined,
  ScissorOutlined,
  ThunderboltFilled,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import MotorModel from './MotorModel';
import ModelControls from './ModelControls';
import ErrorBoundary from '../common/ErrorBoundary';
import PageMeta from '../common/PageMeta';
import { fetchMotor } from '../../api/motors';

function detectWebGL() {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const context =
      canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return Boolean(context);
  } catch (error) {
    return false;
  }
}

export default function Viewer3D() {
  const { id } = useParams();
  const { t } = useTranslation();
  const controlsRef = useRef(null);
  const supportsWebGL = useMemo(detectWebGL, []);

  const [cutaway, setCutaway] = useState(false);
  const [motor, setMotor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    fetchMotor(id, { signal: controller.signal })
      .then((res) => {
        if (active) setMotor(res.data);
      })
      .catch((error) => {
        if (!active || error.code === 'ERR_CANCELED') return;
        setLoadError(error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [id]);

  const resetView = useCallback(() => {
    controlsRef.current?.reset?.();
  }, []);

  if (!supportsWebGL) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 md:px-8">
        <PageMeta title={t('viewer.title')} />
        <Result
          status="info"
          title={t('viewer.unsupported.title')}
          subTitle={t('viewer.unsupported.desc')}
          extra={
            <Space>
              <Link to={`/motors/${id}`}>
                <Button type="primary" icon={<ArrowLeftOutlined />}>
                  {t('viewer.back')}
                </Button>
              </Link>
              <Link to="/catalog">
                <Button>{t('common.nav.catalog')}</Button>
              </Link>
            </Space>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-8">
      <PageMeta title={`${motor?.model || ''} ${t('viewer.title')}`.trim()} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to={`/motors/${id}`}>
          <Button icon={<ArrowLeftOutlined />}>{t('viewer.back')}</Button>
        </Link>
        <Space wrap>
          <Tag color="gold">{t('viewer.demoBadge')}</Tag>
          <Tooltip title={t('viewer.controls.reset')}>
            <Button icon={<RotateLeftOutlined />} onClick={resetView}>
              {t('viewer.controls.reset')}
            </Button>
          </Tooltip>
          <Button
            type={cutaway ? 'primary' : 'default'}
            icon={<ScissorOutlined />}
            onClick={() => setCutaway((value) => !value)}
          >
            {t('viewer.controls.cutaway')}
          </Button>
          <Tooltip title={t('viewer.info')}>
            <Button icon={<InfoCircleOutlined />} aria-label={t('viewer.info')} />
          </Tooltip>
        </Space>
      </div>

      <div className="relative h-[70vh] min-h-[420px] overflow-hidden rounded-xl bg-slate-900">
        <ErrorBoundary
          title={t('viewer.error.title')}
          description={t('viewer.error.desc')}
          className="bg-white"
        >
          <Canvas camera={{ position: [5, 3.2, 6], fov: 45 }} dpr={[1, 2]} frameloop="always">
            <color attach="background" args={['#0f172a']} />
            <ambientLight intensity={0.55} />
            <directionalLight position={[6, 8, 5]} intensity={1.2} />
            <pointLight position={[-5, 3, -4]} intensity={0.4} />
            <Suspense fallback={null}>
              <MotorModel cutaway={cutaway} />
              <ContactShadows
                position={[0, -1.7, 0]}
                opacity={0.5}
                scale={10}
                blur={2.6}
                far={4.5}
                resolution={512}
                color="#000000"
              />
              <ModelControls ref={controlsRef} />
            </Suspense>
          </Canvas>
        </ErrorBoundary>

        <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 backdrop-blur">
          <ThunderboltFilled className="text-blue-400" />
          <span className="text-sm font-medium text-white">
            {t('viewer.title')}
            {motor ? ` · ${motor.model}` : ''}
          </span>
        </div>

        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-4 py-1.5 text-xs text-gray-300 backdrop-blur">
          {t('viewer.hint')}
        </div>

        {loading ? (
          <div className="absolute inset-0 z-20 flex items-center justify-center gap-3 bg-slate-900/60">
            <Spin size="large" />
            <span className="text-white">{t('viewer.loading')}</span>
          </div>
        ) : null}
      </div>

      {loadError ? (
        <Alert
          className="mt-4"
          type="warning"
          showIcon
          message={loadError.status === 404 ? t('detail.notFound') : t('errors.loadFailed')}
          action={
            <Link to="/catalog">
              <Button size="small" icon={<ReloadOutlined />}>
                {t('common.nav.catalog')}
              </Button>
            </Link>
          }
        />
      ) : null}

      <p className="mt-4 text-xs text-gray-500">{t('viewer.info')}</p>
    </div>
  );
}
