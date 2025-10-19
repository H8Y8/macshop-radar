# Contributing to MacShop Radar

Thank you for your interest in contributing to MacShop Radar! This document provides guidelines and best practices for development.

## Table of Contents

- [Development Setup](#development-setup)
- [UI Component Guidelines](#ui-component-guidelines)
- [Code Style](#code-style)
- [Testing](#testing)
- [Git Workflow](#git-workflow)
- [Pull Request Process](#pull-request-process)

## Development Setup

### Prerequisites

- Node.js 18+ and pnpm
- Supabase CLI (for local development)
- Git

### Getting Started

1. Clone the repository:
   ```bash
   git clone https://github.com/your-org/macshop-radar.git
   cd macshop-radar
   ```

2. Install dependencies:
   ```bash
   pnpm install
   ```

3. Set up environment variables:
   ```bash
   cp apps/web/.env.example apps/web/.env.local
   # Edit .env.local with your Supabase credentials
   ```

4. Start development server:
   ```bash
   cd apps/web
   pnpm dev
   ```

5. Visit http://localhost:3000

## UI Component Guidelines

### Using Uiverse.io Components

MacShop Radar uses a curated library of UI components integrated from [Uiverse.io](https://uiverse.io/), an open-source UI library with MIT license. Always check `/src/components/uiverse/` **before creating custom components**.

### Available Component Categories

#### Buttons (`@/components/uiverse/buttons`)

- **PrimaryButton** - Main CTA button with gradient background and hover animations
  ```tsx
  import { PrimaryButton } from '@/components/uiverse';

  <PrimaryButton size="md" loading={isLoading} onClick={handleClick}>
    儲存變更
  </PrimaryButton>
  ```

- **SecondaryButton** - Outlined or ghost button for secondary actions
  ```tsx
  import { SecondaryButton } from '@/components/uiverse';

  <SecondaryButton variant="outlined" size="md">
    取消
  </SecondaryButton>
  ```

- **IconButton** - Circular icon-only button (perfect for FABs)
  ```tsx
  import { IconButton } from '@/components/uiverse';

  <IconButton aria-label="Scroll to top" variant="primary">
    <ArrowUpIcon />
  </IconButton>
  ```

- **ToggleButton** - Selection/chip button with active states
  ```tsx
  import { ToggleButton } from '@/components/uiverse';

  <ToggleButton active={intent === 'sale'} onClick={() => setIntent('sale')}>
    販售行情
  </ToggleButton>
  ```

#### Loaders (`@/components/uiverse/loaders`)

- **Spinner** - Inline loading spinner with variants
  ```tsx
  import { Spinner } from '@/components/uiverse';

  <Spinner size="md" variant="pulse" />
  ```

- **SkeletonCard** - Card skeleton with shimmer animation
  ```tsx
  import { SkeletonCard } from '@/components/uiverse';

  <SkeletonCard variant="model" />  {/* For model cards */}
  <SkeletonCard variant="stat" />   {/* For stat cards */}
  <SkeletonCard variant="listing" /> {/* For listing cards */}
  ```

- **SkeletonTable** - Table row skeleton for loading states
  ```tsx
  import { SkeletonTable } from '@/components/uiverse';

  <SkeletonTable rows={5} />
  ```

#### Feedback (`@/components/uiverse/feedback`)

- **EmptyState** - No data message with optional action
  ```tsx
  import { EmptyState } from '@/components/uiverse';

  <EmptyState
    icon={<InboxIcon />}
    title="目前沒有數據"
    description="最近 14 天沒有販售記錄"
    action={<PrimaryButton>重新載入</PrimaryButton>}
  />
  ```

- **ErrorState** - Error message with retry action
  ```tsx
  import { ErrorState } from '@/components/uiverse';

  <ErrorState
    title="載入失敗"
    message="無法取得資料，請稍後再試"
    action={<PrimaryButton onClick={retry}>重試</PrimaryButton>}
  />
  ```

- **LoadingState** - Full loading state with spinner
  ```tsx
  import { LoadingState } from '@/components/uiverse';

  <LoadingState message="載入趨勢資料中..." />
  ```

### When to Use Custom Components

Create custom components only when:

1. **Specialized data visualizations** - Charts, graphs, complex data displays
2. **Complex business logic UI** - Price calculators, normalization tools
3. **Brand-specific unique designs** - Hero sections, landing pages
4. **Highly specialized interactions** - Domain-specific workflows

Examples of components that should remain custom:
- `SimpleTrendChart` (Recharts integration)
- `SimplePriceOverview` (Business logic for price distribution)
- `Header` (Brand-specific design)
- `Hero` (Marketing content)

### Component Customization Guide

All Uiverse components accept a `className` prop for Tailwind CSS overrides:

```tsx
<PrimaryButton className="mt-4 w-full">
  Custom Spacing & Full Width
</PrimaryButton>

<SkeletonCard className="col-span-2" variant="model" />
```

**Best Practices:**
- Use `className` for spacing, layout, and positioning
- Avoid overriding core styles (colors, animations) unless necessary
- Maintain consistency with the design system

### Animation Guidelines

1. **Duration**: Keep micro-interactions under 300ms
2. **Reduced Motion**: All animations respect `prefers-reduced-motion`
3. **Performance**: Use CSS transforms (`translate`, `scale`) over position changes
4. **GPU Acceleration**: Use `will-change` sparingly and only when needed

```css
/* Good - Uses transform */
.button:hover {
  transform: scale(1.05);
}

/* Avoid - Uses position */
.button:hover {
  top: -2px;
}
```

### Accessibility Requirements

All components must meet WCAG 2.1 AA standards:

1. **Keyboard Navigation**: All interactive elements accessible via Tab, Enter, Space, Arrow keys
2. **Screen Reader Support**: Proper ARIA labels, roles, and live regions
3. **Color Contrast**: Minimum 4.5:1 for text, 3:1 for UI components
4. **Focus Indicators**: Visible focus rings on all interactive elements
5. **Touch Targets**: Minimum 44x44px on mobile devices

Example of accessible button:
```tsx
<IconButton
  aria-label="Scroll to top"  // Required for icon-only buttons
  onClick={scrollToTop}
>
  <ArrowUpIcon />
</IconButton>
```

### Responsive Design

Follow mobile-first approach:

```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
  {/* Mobile: 1 column, Tablet: 2 columns, Desktop: 3 columns */}
</div>
```

### Component Demo Page

Visit `/uiverse-demo` to see all components in action with interactive examples.

## Code Style

### TypeScript

- Use strict TypeScript types
- Avoid `any` type - use `unknown` if type is truly unknown
- Define interfaces for component props
- Use type inference where possible

```tsx
// Good
interface ButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

// Avoid
const handleClick = (e: any) => { ... }
```

### React

- Use functional components with hooks
- Memoize expensive computations with `useMemo`
- Memoize callbacks with `useCallback`
- Use `memo()` for expensive list items
- Keep components small and focused

```tsx
// Good - Memoized expensive component
export const ExpensiveListItem = memo(function ExpensiveListItem({ item }) {
  return <div>{/* render */}</div>;
});
```

### Tailwind CSS

- Use design system tokens (colors, spacing, typography)
- Follow mobile-first responsive design
- Group related utilities together
- Use `clsx` for conditional classes

```tsx
import clsx from 'clsx';

<div className={clsx(
  // Base styles
  'rounded-2xl p-4 transition-all',
  // Conditional styles
  isActive ? 'bg-brand-500 text-white' : 'bg-slate-100 text-slate-700',
  // Responsive styles
  'md:p-6 lg:p-8'
)} />
```

### File Organization

```
component-name/
├── ComponentName.tsx       # Main component
├── ComponentName.test.tsx  # Tests
└── index.ts                # Barrel export
```

## Testing

### Unit Tests

Use Vitest and React Testing Library:

```tsx
import { render, screen } from '@testing-library/react';
import { PrimaryButton } from './PrimaryButton';

test('renders button with text', () => {
  render(<PrimaryButton>Click me</PrimaryButton>);
  expect(screen.getByText('Click me')).toBeInTheDocument();
});
```

### Running Tests

```bash
# Run all tests
pnpm test

# Run with coverage
pnpm test:coverage

# Run in watch mode
pnpm test:watch
```

### Test Coverage Requirements

- **Core modules**: ≥ 80% coverage
- **UI components**: ≥ 70% coverage
- **Utilities**: ≥ 90% coverage

## Git Workflow

### Branch Naming

- Feature: `feature/description`
- Bug fix: `fix/description`
- Hotfix: `hotfix/description`
- Refactor: `refactor/description`

### Commit Messages

Follow Conventional Commits:

```
type(scope): subject

body (optional)

footer (optional)
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation
- `style`: Formatting, missing semicolons, etc.
- `refactor`: Code restructuring
- `test`: Adding tests
- `chore`: Maintenance

Examples:
```
feat(ui): add Uiverse.io button components

fix(model-detail): correct capacity selector loading state

docs(contributing): add UI component guidelines
```

## Pull Request Process

1. **Create feature branch** from `main`
2. **Implement changes** following code style guidelines
3. **Write tests** for new functionality
4. **Update documentation** if needed
5. **Run linter and tests**:
   ```bash
   pnpm lint
   pnpm test
   ```
6. **Commit changes** with conventional commit messages
7. **Push to remote** and create Pull Request
8. **Request review** from team members
9. **Address feedback** and update PR
10. **Merge** once approved and CI passes

### PR Checklist

- [ ] Code follows style guidelines
- [ ] Tests pass locally
- [ ] New tests added for new features
- [ ] Documentation updated
- [ ] No console errors or warnings
- [ ] Accessibility tested (keyboard nav, screen reader)
- [ ] Mobile responsive design verified
- [ ] Performance impact assessed

## Design System Reference

### Colors

```tsx
// Brand colors
'brand-400', 'brand-500', 'brand-600'

// Semantic colors
'emerald-500'  // Success
'rose-500'     // Error
'blue-500'     // Info
'amber-500'    // Warning

// Neutrals (dark theme)
'slate-50' to 'slate-950'
```

### Spacing Scale (8px grid)

```tsx
'gap-2'   // 8px
'gap-4'   // 16px
'gap-6'   // 24px
'gap-8'   // 32px
'gap-12'  // 48px
```

### Typography Scale

```tsx
'text-xs'    // 12px - Captions
'text-sm'    // 14px - Secondary text
'text-base'  // 16px - Body text
'text-lg'    // 18px - Large body
'text-xl'    // 20px - Card titles (H3)
'text-2xl'   // 24px - Section headers (H2)
'text-3xl'   // 30px - Page titles (H1)
'text-4xl'   // 36px - Display headlines
```

### Border Radius

```tsx
'rounded-xl'   // 12px - Small elements
'rounded-2xl'  // 16px - Cards, buttons
'rounded-3xl'  // 24px - Large containers
```

## Questions?

If you have questions or need help, please:

1. Check existing documentation
2. Browse the `/uiverse-demo` page for component examples
3. Open an issue on GitHub
4. Contact the development team

## License

By contributing to MacShop Radar, you agree that your contributions will be licensed under the project's license.

---

Thank you for contributing to MacShop Radar! 🚀
