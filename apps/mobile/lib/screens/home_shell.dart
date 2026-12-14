import 'package:flutter/material.dart';
import '../services/api_client.dart';
import '../widgets/abda_logo.dart';
import 'class_groups_screen.dart';
import 'login_screen.dart';
import 'notices_screen.dart';
import 'students_screen.dart';
import 'teachers_screen.dart';
import 'users_screen.dart';

enum AppSection { classes, students, teachers, users, notices }

class _NavItem {
  const _NavItem({
    required this.section,
    required this.label,
    required this.icon,
    required this.selectedIcon,
  });

  final AppSection section;
  final String label;
  final IconData icon;
  final IconData selectedIcon;
}

class HomeShell extends StatefulWidget {
  const HomeShell({super.key, required this.api});

  final ApiClient api;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  AppSection _section = AppSection.classes;
  final _scaffoldKey = GlobalKey<ScaffoldState>();

  static const _wideBreakpoint = 900.0;
  static const _mediumBreakpoint = 600.0;

  List<_NavItem> get _items {
    return [
      const _NavItem(
        section: AppSection.classes,
        label: 'Turmas',
        icon: Icons.groups_outlined,
        selectedIcon: Icons.groups,
      ),
      const _NavItem(
        section: AppSection.students,
        label: 'Alunos',
        icon: Icons.school_outlined,
        selectedIcon: Icons.school,
      ),
      if (widget.api.isStaff)
        const _NavItem(
          section: AppSection.teachers,
          label: 'Professores',
          icon: Icons.badge_outlined,
          selectedIcon: Icons.badge,
        ),
      if (widget.api.isSystemAnalyst)
        const _NavItem(
          section: AppSection.users,
          label: 'Usuários',
          icon: Icons.manage_accounts_outlined,
          selectedIcon: Icons.manage_accounts,
        ),
      const _NavItem(
        section: AppSection.notices,
        label: 'Avisos',
        icon: Icons.campaign_outlined,
        selectedIcon: Icons.campaign,
      ),
    ];
  }

  int get _selectedIndex {
    final idx = _items.indexWhere((e) => e.section == _section);
    return idx < 0 ? 0 : idx;
  }

  void _selectIndex(int index) {
    final item = _items[index];
    setState(() => _section = item.section);
    final scaffold = _scaffoldKey.currentState;
    if (scaffold?.isDrawerOpen ?? false) {
      Navigator.of(context).pop();
    }
  }

  Future<void> _logout() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        icon: const Icon(Icons.logout),
        title: const Text('Sair da conta?'),
        content: const Text('Você precisará entrar novamente para continuar.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Sair')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    widget.api.logout();
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => LoginScreen(api: widget.api)),
      (_) => false,
    );
  }

  Widget _page() {
    switch (_section) {
      case AppSection.classes:
        return ClassGroupsScreen(api: widget.api);
      case AppSection.students:
        return StudentsScreen(api: widget.api);
      case AppSection.teachers:
        return TeachersScreen(api: widget.api);
      case AppSection.users:
        return UsersScreen(api: widget.api);
      case AppSection.notices:
        return NoticesScreen(api: widget.api);
    }
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final permanent = width >= _wideBreakpoint;
    final rail = width >= _mediumBreakpoint && width < _wideBreakpoint;
    final compact = width < _mediumBreakpoint;
    final scheme = Theme.of(context).colorScheme;
    final userName = widget.api.user?['displayName']?.toString() ?? 'Usuário';
    final userEmail = widget.api.user?['email']?.toString() ?? '';
    final role = widget.api.roleLabel;
    final items = _items;

    return Scaffold(
      key: _scaffoldKey,
      backgroundColor: scheme.surface,
      drawer: permanent || rail
          ? null
          : _AppNavigationDrawer(
              items: items,
              selectedIndex: _selectedIndex,
              onSelect: _selectIndex,
              onLogout: _logout,
              userName: userName,
              userEmail: userEmail,
              roleLabel: role,
            ),
      bottomNavigationBar: compact
          ? NavigationBar(
              selectedIndex: _selectedIndex,
              onDestinationSelected: _selectIndex,
              destinations: [
                for (final item in items)
                  NavigationDestination(
                    icon: Icon(item.icon),
                    selectedIcon: Icon(item.selectedIcon),
                    label: item.label,
                  ),
              ],
            )
          : null,
      body: Row(
        children: [
          if (permanent)
            _AppNavigationDrawer(
              items: items,
              selectedIndex: _selectedIndex,
              onSelect: _selectIndex,
              onLogout: _logout,
              userName: userName,
              userEmail: userEmail,
              roleLabel: role,
              permanent: true,
            ),
          if (rail)
            _AppNavigationRail(
              items: items,
              selectedIndex: _selectedIndex,
              onSelect: _selectIndex,
              onLogout: _logout,
            ),
          Expanded(
            child: Column(
              children: [
                _AppTopBar(
                  showMenu: compact,
                  onOpenMenu: () => _scaffoldKey.currentState?.openDrawer(),
                  userName: userName,
                  roleLabel: role,
                  onLogout: _logout,
                ),
                Expanded(child: _page()),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _AppTopBar extends StatelessWidget {
  const _AppTopBar({
    required this.showMenu,
    required this.onOpenMenu,
    required this.userName,
    required this.roleLabel,
    required this.onLogout,
  });

  final bool showMenu;
  final VoidCallback onOpenMenu;
  final String userName;
  final String roleLabel;
  final VoidCallback onLogout;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Material(
      color: scheme.surface,
      child: SafeArea(
        bottom: false,
        child: Container(
          height: 64,
          padding: const EdgeInsets.symmetric(horizontal: 8),
          decoration: BoxDecoration(
            border: Border(
              bottom: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.6)),
            ),
          ),
          child: Row(
            children: [
              if (showMenu)
                IconButton(
                  tooltip: 'Menu',
                  onPressed: onOpenMenu,
                  icon: const Icon(Icons.menu),
                ),
              const SizedBox(width: 4),
              const AbdaLogo(size: 32, variant: AbdaLogoVariant.icon),
              const SizedBox(width: 10),
              Flexible(
                child: Text(
                  'Musicalizar - Abda',
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                        color: scheme.primary,
                      ),
                ),
              ),
              const Spacer(),
              if (MediaQuery.sizeOf(context).width >= 480) ...[
                Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      userName,
                      style: Theme.of(context).textTheme.labelLarge?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                    ),
                    Text(
                      roleLabel,
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                            color: scheme.onSurfaceVariant,
                          ),
                    ),
                  ],
                ),
                const SizedBox(width: 4),
              ],
              IconButton(
                tooltip: 'Sair',
                onPressed: onLogout,
                icon: const Icon(Icons.logout),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AppNavigationRail extends StatelessWidget {
  const _AppNavigationRail({
    required this.items,
    required this.selectedIndex,
    required this.onSelect,
    required this.onLogout,
  });

  final List<_NavItem> items;
  final int selectedIndex;
  final ValueChanged<int> onSelect;
  final VoidCallback onLogout;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Material(
      color: scheme.surfaceContainerLow,
      child: SafeArea(
        child: NavigationRail(
          selectedIndex: selectedIndex,
          onDestinationSelected: onSelect,
          labelType: NavigationRailLabelType.all,
          groupAlignment: -0.9,
          leading: const Padding(
            padding: EdgeInsets.only(top: 12, bottom: 16),
            child: AbdaLogo(size: 40, variant: AbdaLogoVariant.icon),
          ),
          trailing: Expanded(
            child: Align(
              alignment: Alignment.bottomCenter,
              child: Padding(
                padding: const EdgeInsets.only(bottom: 16),
                child: IconButton(
                  tooltip: 'Sair',
                  onPressed: onLogout,
                  icon: const Icon(Icons.logout),
                ),
              ),
            ),
          ),
          destinations: [
            for (final item in items)
              NavigationRailDestination(
                icon: Icon(item.icon),
                selectedIcon: Icon(item.selectedIcon),
                label: Text(item.label),
              ),
          ],
        ),
      ),
    );
  }
}

class _AppNavigationDrawer extends StatelessWidget {
  const _AppNavigationDrawer({
    required this.items,
    required this.selectedIndex,
    required this.onSelect,
    required this.onLogout,
    required this.userName,
    required this.userEmail,
    required this.roleLabel,
    this.permanent = false,
  });

  final List<_NavItem> items;
  final int selectedIndex;
  final ValueChanged<int> onSelect;
  final VoidCallback onLogout;
  final String userName;
  final String userEmail;
  final String roleLabel;
  final bool permanent;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final drawer = NavigationDrawer(
      selectedIndex: selectedIndex,
      onDestinationSelected: onSelect,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(24, 28, 24, 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const AbdaLogo(size: 48),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      'Musicalizar - Abda',
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w700,
                            color: scheme.primary,
                          ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Text(
                'Gestão acadêmica',
                style: Theme.of(context).textTheme.labelLarge?.copyWith(
                      color: scheme.onSurfaceVariant,
                    ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        for (final item in items)
          NavigationDrawerDestination(
            icon: Icon(item.icon),
            selectedIcon: Icon(item.selectedIcon),
            label: Text(item.label),
          ),
        const Divider(indent: 28, endIndent: 28),
        Padding(
          padding: const EdgeInsets.fromLTRB(24, 8, 24, 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(userName, style: Theme.of(context).textTheme.titleSmall),
              Text(
                roleLabel,
                style: Theme.of(context).textTheme.labelMedium?.copyWith(
                      color: scheme.primary,
                      fontWeight: FontWeight.w600,
                    ),
              ),
              Text(
                userEmail,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: scheme.onSurfaceVariant,
                    ),
              ),
            ],
          ),
        ),
        ListTile(
          contentPadding: const EdgeInsets.symmetric(horizontal: 28),
          leading: const Icon(Icons.logout),
          title: const Text('Sair'),
          onTap: onLogout,
        ),
      ],
    );

    if (!permanent) return drawer;

    return Material(
      color: scheme.surfaceContainerLow,
      child: DecoratedBox(
        decoration: BoxDecoration(
          border: Border(
            right: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.7)),
          ),
        ),
        child: SizedBox(
          width: 304,
          child: SafeArea(child: drawer),
        ),
      ),
    );
  }
}
