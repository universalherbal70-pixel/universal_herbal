import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { CustomerType } from "@herbal/types";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Avatar,
  Card,
  Chip,
  EmptyState,
  FadeIn,
  Pill,
  PressableScale,
  Screen,
  SearchField,
} from "@/components/ui";
import { errorMessage } from "@/api";
import { compactInr, shortDate, titleCase } from "@/format";
import { colors, fonts, radius, shadow } from "@/theme";
import { useApp } from "@/store";

const filters: Array<{ id: "all" | CustomerType; label: string }> = [
  { id: "all", label: "All" },
  { id: "clinic", label: "Clinics" },
  { id: "retail", label: "Retail" },
  { id: "distributor", label: "Distributors" },
  { id: "wellness", label: "Wellness" },
];

export default function CustomersScreen() {
  const router = useRouter();
  const { customers, addCustomer } = useApp();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all");
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return customers.filter((customer) => {
      const matchesType = filter === "all" || customer.type === filter;
      const matchesSearch =
        query.length === 0 ||
        customer.name.toLowerCase().includes(query) ||
        (customer.company ?? "").toLowerCase().includes(query) ||
        customer.city.toLowerCase().includes(query);
      return matchesType && matchesSearch;
    });
  }, [customers, filter, search]);

  const totalValue = customers.reduce((sum, customer) => sum + customer.lifetimeValue, 0);

  return (
    <Screen
      eyebrow="Relationships"
      title="Customers"
      subtitle="The people, clinics and shops who carry your herbs into the world."
      rightIcon="person-add-outline"
      onRightPress={() => setOpen(true)}
    >
      <FadeIn index={0}>
        <Card tone="sand" style={styles.summary}>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryLabel}>Lifetime value</Text>
            <Text style={styles.summaryValue}>{compactInr(totalValue)}</Text>
            <Text style={styles.summaryHint}>{customers.length} relationships in your workspace</Text>
          </View>
          <View style={styles.summaryIcon}>
            <Ionicons name="heart-outline" size={22} color={colors.emerald} />
          </View>
        </Card>
      </FadeIn>

      <FadeIn index={1} style={{ gap: 12 }}>
        <SearchField value={search} onChangeText={setSearch} placeholder="Search people, shops, cities" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingRight: 8 }}
        >
          {filters.map((item) => (
            <Chip
              key={item.id}
              label={item.label}
              active={filter === item.id}
              onPress={() => setFilter(item.id)}
            />
          ))}
        </ScrollView>
      </FadeIn>

      <View style={{ gap: 10 }}>
        {filtered.map((customer, index) => (
          <FadeIn key={customer.id} index={index + 2}>
            <PressableScale
              accessibilityLabel={`Open ${customer.name}`}
              onPress={() => {
                void Haptics.selectionAsync();
                router.push(`/customer/${customer.id}`);
              }}
            >
              <Card style={styles.customer}>
                <View style={styles.customerTop}>
                  <Avatar initials={customer.initials} accent={customer.accent} size={46} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text numberOfLines={1} style={styles.name}>
                        {customer.name}
                      </Text>
                      <Pill label={customer.status} tone={customer.status} />
                    </View>
                    <Text numberOfLines={1} style={styles.meta}>
                      {customer.company ?? titleCase(customer.type)} · {customer.city}
                    </Text>
                  </View>
                </View>

                <View style={styles.stats}>
                  <View style={styles.stat}>
                    <Text style={styles.statLabel}>Value</Text>
                    <Text style={styles.statValue}>{compactInr(customer.lifetimeValue)}</Text>
                  </View>
                  <View style={styles.stat}>
                    <Text style={styles.statLabel}>Orders</Text>
                    <Text style={styles.statValue}>{customer.ordersCount}</Text>
                  </View>
                  <View style={styles.stat}>
                    <Text style={styles.statLabel}>Last order</Text>
                    <Text style={styles.statValue}>
                      {customer.lastOrderAt ? shortDate(customer.lastOrderAt) : "—"}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.inkFaint} />
                </View>
              </Card>
            </PressableScale>
          </FadeIn>
        ))}
        {filtered.length === 0 ? (
          <EmptyState
            icon="search-outline"
            title="No one by that name"
            detail="Try another spelling, or clear the filter to see every relationship."
          />
        ) : null}
      </View>

      <AddCustomerSheet
        visible={open}
        onClose={() => setOpen(false)}
        onSave={async (input) => {
          const customer = await addCustomer(input);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setOpen(false);
          router.push(`/customer/${customer.id}`);
        }}
      />
    </Screen>
  );
}

function AddCustomerSheet({
  visible,
  onClose,
  onSave,
}: {
  visible: boolean;
  onClose: () => void;
  onSave: (input: {
    name: string;
    email: string;
    phone: string;
    city: string;
    state: string;
    type: CustomerType;
    notes?: string;
  }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [type, setType] = useState<CustomerType>("retail");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName("");
    setEmail("");
    setPhone("");
    setCity("");
    setState("");
    setType("retail");
    setError("");
  };

  const submit = async () => {
    if (saving) return;
    if (name.trim().length < 2 || !email.includes("@") || phone.trim().length < 8 || city.trim().length < 2 || state.trim().length < 2) {
      setError("Add a name, valid email, phone, city and state to continue.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        city: city.trim(),
        state: state.trim(),
        type,
      });
      reset();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <SafeAreaView edges={["bottom"]} style={styles.sheet}>
            <View style={styles.grabber} />
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetEyebrow}>New relationship</Text>
                <Text style={styles.sheetTitle}>Add a customer</Text>
              </View>
              <Pressable onPress={onClose} style={styles.close}>
                <Ionicons name="close" size={18} color={colors.forest} />
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={{ gap: 12, paddingBottom: 16 }}>
                <Field label="Name" value={name} onChangeText={setName} placeholder="Green Valley Clinic" />
                <Field
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="care@clinic.in"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                <Field
                  label="Phone"
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="+91 98200 00000"
                  keyboardType="phone-pad"
                />
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field label="City" value={city} onChangeText={setCity} placeholder="Pune" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="State" value={state} onChangeText={setState} placeholder="Maharashtra" />
                  </View>
                </View>
                <View style={{ gap: 7 }}>
                  <Text style={styles.label}>Type</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {(["retail", "clinic", "distributor", "wellness"] as CustomerType[]).map((item) => (
                      <Chip
                        key={item}
                        label={titleCase(item)}
                        active={type === item}
                        onPress={() => setType(item)}
                      />
                    ))}
                  </View>
                </View>
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Pressable
                  onPress={() => void submit()}
                  disabled={saving}
                  style={[styles.save, saving && { opacity: 0.7 }]}
                >
                  <Text style={styles.saveText}>
                    {saving ? "Saving…" : "Save relationship"}
                  </Text>
                  <Ionicons name="checkmark" size={18} color={colors.card} />
                </Pressable>
              </View>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function Field({
  label,
  ...props
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: "default" | "email-address" | "phone-pad";
  autoCapitalize?: "none" | "sentences";
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...props}
        placeholderTextColor={colors.inkFaint}
        style={styles.input}
        autoCorrect={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: "row", alignItems: "center", padding: 18 },
  summaryLabel: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: colors.inkSoft,
  },
  summaryValue: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.forest,
    marginTop: 4,
    letterSpacing: -0.5,
  },
  summaryHint: { fontFamily: fonts.body, fontSize: 11, color: colors.inkSoft, marginTop: 3 },
  summaryIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.mintSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  customer: { padding: 15, gap: 13 },
  customerTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flex: 1, fontFamily: fonts.bold, fontSize: 14, color: colors.forest },
  meta: { fontFamily: fonts.body, fontSize: 11.5, color: colors.inkSoft, marginTop: 3 },
  stats: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 11,
  },
  stat: { gap: 2 },
  statLabel: {
    fontFamily: fonts.semibold,
    fontSize: 9,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: colors.inkFaint,
  },
  statValue: { fontFamily: fonts.bold, fontSize: 12, color: colors.ink },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 20,
    maxHeight: "88%",
  },
  grabber: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.lineStrong,
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  sheetEyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    letterSpacing: 1.3,
    textTransform: "uppercase",
    color: colors.emerald,
  },
  sheetTitle: { fontFamily: fonts.display, fontSize: 25, color: colors.forest, marginTop: 3 },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.inkSoft },
  input: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    height: 48,
    paddingHorizontal: 13,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.ink,
  },
  error: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.rose },
  save: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.forest,
    marginTop: 2,
    ...shadow,
  },
  saveText: { fontFamily: fonts.bold, fontSize: 14, color: colors.card },
});
