part of 'main.dart';

// ═════════════════════════ الحركة ═════════════════════════
// مجموعة واحدة من المدد والمنحنيات مستخدمة في كل التطبيق.
// الشكل وقت السكون ما اتغيرش: اللي اتظبط هو التوقيت والاستجابة بس.

class Motion {
  const Motion._();

  /// لمسة صغيرة: ضغط الزرار وتغيير حالة بسيط.
  static const Duration d1 = Duration(milliseconds: 90);

  /// دخول عنصر صغير: كارت أو سطر أو شارة.
  static const Duration d2 = Duration(milliseconds: 320);

  /// شيت أو صفحة بتتحرك.
  static const Duration d3 = Duration(milliseconds: 300);

  /// الأرقام بس، من القيمة القديمة للجديدة.
  static const Duration d4 = Duration(milliseconds: 1000);

  /// منحنيات: قياسي، دخول، خروج، وذيل طويل للأرقام.
  static const Curve standard = Cubic(0.2, 0, 0, 1);
  static const Curve enter = Cubic(0.05, 0.7, 0.1, 1);
  static const Curve exit = Cubic(0.32, 0, 0.78, 0.12);
  static const Curve out = Cubic(0.16, 1, 0.3, 1);

  /// 26 مللي بين العنصر والتاني، وبعد تاسع عنصر بيبدأوا مع بعض.
  static const int staggerStep = 55;
  static const int staggerMax = 8;

  /// لما المستخدم يطلب تقليل الحركة من إعدادات النظام.
  static bool calm(BuildContext context) =>
      MediaQuery.maybeOf(context)?.disableAnimations ?? false;

  static int delayFor(int index) {
    final i = index < 0 ? 0 : (index > staggerMax ? staggerMax : index);
    return i * staggerStep;
  }
}

/// ضغط: العنصر بيصغر شوية تحت الصباع، واللمسة بتفضل لعنصر نفسه.
class Pressable extends StatefulWidget {
  final Widget child;
  const Pressable({super.key, required this.child});

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _down = false;

  void _set(bool v) {
    if (_down == v) return;
    setState(() => _down = v);
  }

  @override
  Widget build(BuildContext context) {
    final calm = Motion.calm(context);
    return Listener(
      onPointerDown: (_) {
        if (!calm) _set(true);
      },
      onPointerUp: (_) => _set(false),
      onPointerCancel: (_) => _set(false),
      child: AnimatedScale(
        scale: _down && !calm ? 0.94 : 1,
        duration: Motion.d1,
        curve: Motion.standard,
        child: widget.child,
      ),
    );
  }
}

/// دخول: صعود بسيط مع ظهور، متأخر حسب ترتيب العنصر وبسقف.
class StaggerIn extends StatefulWidget {
  final Widget child;
  final int index;
  final double rise;
  final double scaleFrom;
  const StaggerIn({
    super.key,
    required this.child,
    this.index = 0,
    this.rise = 14,
    this.scaleFrom = 1,
  });

  @override
  State<StaggerIn> createState() => _StaggerInState();
}

class _StaggerInState extends State<StaggerIn>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c =
      AnimationController(vsync: this, duration: Motion.d2);
  Timer? _timer;
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (Motion.calm(context)) {
      _c.value = 1;
      return;
    }
    final ms = Motion.delayFor(widget.index);
    if (ms == 0) {
      _c.forward();
    } else {
      _timer = Timer(Duration(milliseconds: ms), () {
        if (mounted) _c.forward();
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _c,
      builder: (context, child) {
        final t = Motion.enter.transform(_c.value);
        final moved = Transform.translate(
          offset: Offset(0, (1 - t) * widget.rise),
          child: child,
        );
        return Opacity(
          opacity: t,
          child: widget.scaleFrom == 1
              ? moved
              : Transform.scale(
                  scale: widget.scaleFrom + (1 - widget.scaleFrom) * t,
                  child: moved,
                ),
        );
      },
      child: widget.child,
    );
  }
}

/// انتقال الصفحات: نفس منحنى الدخول، وبيحترم تقليل الحركة.
class MotionPageTransitionsBuilder extends PageTransitionsBuilder {
  const MotionPageTransitionsBuilder();

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    if (Motion.calm(context)) return child;
    final curved = CurvedAnimation(
      parent: animation,
      curve: Motion.enter,
      reverseCurve: Motion.exit,
    );
    return FadeTransition(
      opacity: curved,
      child: SlideTransition(
        position: Tween<Offset>(
          begin: const Offset(0, 0.05),
          end: Offset.zero,
        ).animate(curved),
        child: child,
      ),
    );
  }
}

/// ستايل موحّد للشيت اللي بيطلع من تحت.
AnimationStyle motionSheetStyle(BuildContext context) {
  if (Motion.calm(context)) {
    return const AnimationStyle(
        duration: Duration.zero, reverseDuration: Duration.zero);
  }
  return const AnimationStyle(
    duration: Motion.d3,
    reverseDuration: Motion.d1,
    curve: Motion.enter,
    reverseCurve: Motion.exit,
  );
}

/// شيت من تحت: نفس حركة التطبيق، وبيحترم تقليل الحركة من إعدادات النظام.
Future<T?> showMotionSheet<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool isScrollControlled = false,
  bool showDragHandle = false,
  bool useSafeArea = false,
}) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: isScrollControlled,
    showDragHandle: showDragHandle,
    useSafeArea: useSafeArea,
    sheetAnimationStyle: motionSheetStyle(context),
    builder: builder,
  );
}

/// حقل نصّي بحركة: الإطار بيتلوّن ويبقى أتخن وهو مركّز عليه،
/// وبيرجع لشكله الافتراضي بالظبط أول ما تسيبه.
class MotionTextField extends StatefulWidget {
  final TextEditingController controller;
  final String label;
  final String? hint;
  final IconData? icon;
  final int maxLines;
  const MotionTextField({
    super.key,
    required this.controller,
    required this.label,
    this.hint,
    this.icon,
    this.maxLines = 1,
  });

  @override
  State<MotionTextField> createState() => _MotionTextFieldState();
}

class _MotionTextFieldState extends State<MotionTextField>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
      vsync: this, duration: const Duration(milliseconds: 220));
  final FocusNode _fn = FocusNode();

  @override
  void initState() {
    super.initState();
    _fn.addListener(_onFocus);
  }

  void _onFocus() {
    if (!mounted) return;
    if (Motion.calm(context)) {
      _c.value = _fn.hasFocus ? 1 : 0;
      return;
    }
    if (_fn.hasFocus) {
      _c.forward();
    } else {
      _c.reverse();
    }
  }

  @override
  void dispose() {
    _fn.removeListener(_onFocus);
    _fn.dispose();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return AnimatedBuilder(
      animation: _c,
      builder: (context, _) {
        final t = Motion.standard.transform(_c.value);
        final border = OutlineInputBorder(
          borderSide: BorderSide(
            color: Color.lerp(cs.outline, cs.primary, t)!,
            width: 1 + t,
          ),
        );
        return TextField(
          controller: widget.controller,
          focusNode: _fn,
          maxLines: widget.maxLines,
          decoration: InputDecoration(
            labelText: widget.label,
            hintText: widget.hint,
            prefixIcon: widget.icon == null ? null : Icon(widget.icon),
            border: border,
            enabledBorder: border,
            focusedBorder: border,
            filled: true,
          ),
        );
      },
    );
  }
}

/// اهتزاز قصير لما حقل مطلوب يكون ناقص — بيتفعّل من برّه بمفتاح.
class ShakeBox extends StatefulWidget {
  final Widget child;
  const ShakeBox({super.key, required this.child});

  @override
  ShakeBoxState createState() => ShakeBoxState();
}

class ShakeBoxState extends State<ShakeBox>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
      vsync: this, duration: const Duration(milliseconds: 460));

  void shake() {
    if (!mounted) return;
    if (Motion.calm(context)) return;
    _c.forward(from: 0);
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _c,
      builder: (context, child) {
        final t = _c.value;
        final dx = (t == 0 || t == 1) ? 0.0 : sin(t * pi * 5) * (1 - t) * 9;
        return Transform.translate(offset: Offset(dx, 0), child: child);
      },
      child: widget.child,
    );
  }
}
