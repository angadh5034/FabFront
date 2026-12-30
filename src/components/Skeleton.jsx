import './Skeleton.css';

function Skeleton({
  variant = 'rect',
  width = '100%',
  height = '16px',
  radius,
  className = '',
  style,
}) {
  const variantClass = `bfab-skeleton-${variant}`;
  return (
    <span
      aria-hidden="true"
      className={`bfab-skeleton ${variantClass} ${className}`.trim()}
      style={{
        width,
        height,
        ...(radius !== undefined ? { borderRadius: radius } : {}),
        ...style,
      }}
    />
  );
}

export function TableSkeleton({ rows = 5, columns = 4 }) {
  const gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
  return (
    <div className="bfab-table-skeleton" aria-label="Loading table data">
      <div
        className="bfab-table-skeleton-row bfab-table-skeleton-head"
        style={{ gridTemplateColumns }}
      >
        {Array.from({ length: columns }).map((_, colIdx) => (
          <Skeleton key={colIdx} variant="text" height="14px" width="75%" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div
          className="bfab-table-skeleton-row"
          style={{ gridTemplateColumns }}
          key={rowIdx}
        >
          {Array.from({ length: columns }).map((__, colIdx) => (
            <Skeleton
              key={colIdx}
              variant="text"
              height="14px"
              width={colIdx === 0 ? '85%' : '65%'}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export default Skeleton;
