import React, { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Briefcase,
  ChevronRight,
  DollarSign,
  Edit2,
  FileCheck,
  FileType,
  Filter,
  FolderOpen,
  Info,
  MapPin,
  MessageSquare,
  Plus,
  Save,
  Scale,
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Bar } from "recharts";
import { rgb } from "pdf-lib";
import { api } from "../../components/erp/erpApi";

export default function RecordTypesView({
  language,
  myPermissions,
  setActiveTab: setParentActiveTab,
  setSelectedCategory,
  records = [],
}: {
  language: "vi" | "en";
  myPermissions?: any;
  setActiveTab?: (tab: string) => void;
  setSelectedCategory?: (category: string) => void;
  records?: any[];
}) {
  const [showAddType, setShowAddType] = useState(false);
  const [recordTypes, setRecordTypes] = useState<any[]>([]);
  const [editingType, setEditingType] = useState<any>(null);
  const [selectedTypeForDetail, setSelectedTypeForDetail] = useState<any | null>(null);
  const [itemToDelete, setItemToDelete] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "active" | "core">("all");
  const [formData, setFormData] = useState({
    type_code: "",
    type_name: "",
    description: "",
    display_color: "bg-blue-500",
  });

  const loadRecordTypes = async () => {
    try {
      const data = await api.req("/api/record-types");
      setRecordTypes(data);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadRecordTypes();
  }, []);

  const handleEdit = (type: any) => {
    setEditingType(type);
    setFormData({
      type_code: type.type_code,
      type_name: type.type_name,
      description: type.description,
      display_color: type.display_color,
    });
    setShowAddType(true);
  };

  const handleCreateOrUpdate = async () => {
    try {
      if (editingType) {
        await api.req(`/api/record-types/${editingType.id}`, "PUT", {
          ...formData,
          active: editingType.active,
        });
      } else {
        await api.req("/api/record-types", "POST", formData);
      }
      setShowAddType(false);
      setEditingType(null);
      setFormData({
        type_code: "",
        type_name: "",
        description: "",
        display_color: "bg-blue-500",
      });
      loadRecordTypes();
    } catch (e) {
      console.error(e);
      alert(language === "vi" ? "Có lỗi xảy ra" : "Error saving record type");
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;
    try {
      await api.req(`/api/record-types/${itemToDelete}`, "DELETE");
      loadRecordTypes();
      setItemToDelete(null);
    } catch (e) {
      console.error(e);
      alert(
        language === "vi"
          ? "Có lỗi xảy ra khi xóa"
          : "Error deleting record type",
      );
    }
  };

  const closeForm = () => {
    setShowAddType(false);
    setEditingType(null);
    setFormData({
      type_code: "",
      type_name: "",
      description: "",
      display_color: "bg-blue-500",
    });
  };

  const now = new Date();
  const currentDateStr = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;

  const t = {
    vi: {
      title: "Loại hồ sơ",
      subtitle: currentDateStr,
      manageRecordTypes: "Quản lý loại hồ sơ",
      addRecordType: "Thêm loại hồ sơ",
      editRecordType: "Sửa loại hồ sơ",
      cancel: "Hủy",
      add: "Thêm",
      save: "Lưu",
      typeCode: "Mã loại",
      typeCodePlaceholder: "VD: TV, HS, DS...",
      typeName: "Tên loại hồ sơ",
      typeNamePlaceholder: "Nhập tên loại hồ sơ",
      description: "Mô tả",
      descriptionPlaceholder: "Nhập mô tả chi tiết",
      displayColor: "Màu sắc hiển thị",
      systemCode: "Mã hệ thống",
      active: "Đang hoạt động",
      deleteConfirmTitle: "Xóa loại hồ sơ",
      deleteConfirmDesc:
        "Bạn có chắc chắn muốn xóa loại hồ sơ này? Hành động này không thể hoàn tác.",
      yes: "Có (Yes)",
      no: "Không (No)",
    },
    en: {
      title: "Record Types",
      subtitle: currentDateStr,
      manageRecordTypes: "Manage Record Types",
      addRecordType: "Add Record Type",
      editRecordType: "Edit Record Type",
      cancel: "Cancel",
      add: "Add",
      save: "Save",
      typeCode: "Type Code",
      typeCodePlaceholder: "Ex: TV, HS, DS...",
      typeName: "Record Type Name",
      typeNamePlaceholder: "Enter record type name",
      description: "Description",
      descriptionPlaceholder: "Enter detailed description",
      displayColor: "Display Color",
      systemCode: "System Code",
      active: "Active",
      deleteConfirmTitle: "Delete Record Type",
      deleteConfirmDesc:
        "Are you sure you want to delete this record type? This action cannot be undone.",
      yes: "Yes",
      no: "No",
    },
  }[language];

  const getColorClasses = (colorClass: string) => {
    const colorMap: any = {
      "bg-blue-500": { bg: "bg-blue-100", text: "text-blue-700" },
      "bg-rose-500": { bg: "bg-[rgb(255,228,230)]", text: "text-rose-700" },
      "bg-orange-500": { bg: "bg-amber-100", text: "text-amber-800" },
      "bg-pink-500": { bg: "bg-pink-100", text: "text-pink-700" },
      "bg-purple-500": { bg: "bg-[#f3e8ff]", text: "text-purple-700" },
      "bg-emerald-500": { bg: "bg-[#d1fae5]", text: "text-emerald-700" },
      "bg-amber-500": { bg: "bg-[#fef3c7]", text: "text-amber-700" },
      "bg-indigo-500": { bg: "bg-gradient-to-br from-[#dff3ef] via-[#dbeafe] to-[#ede9fe]", text: "text-[#0f766e]" },
      "bg-gray-500": { bg: "bg-[#f1f5f9]", text: "text-slate-700" },
    };
    return (
      colorMap[colorClass] || { bg: "bg-slate-100", text: "text-slate-700" }
    );
  };

  const getCardStyle = (colorClass: string, code: string, name: string) => {
    const lowerCode = (code || "").toLowerCase();
    const lowerName = (name || "").toLowerCase();
    
    let icon = FolderOpen;
    if (lowerCode === "ds" || lowerName.includes("dân sự")) {
      icon = Scale;
    } else if (lowerCode === "hc" || lowerName.includes("hành chính")) {
      icon = FileCheck;
    } else if (lowerCode === "hs" || lowerName.includes("hình sự")) {
      icon = Shield;
    } else if (lowerCode === "hngđ" || lowerName.includes("hôn nhân") || lowerName.includes("gia đình")) {
      icon = Users;
    } else if (lowerCode === "kdtm" || lowerName.includes("kinh doanh") || lowerName.includes("thương mại")) {
      icon = DollarSign;
    } else if (lowerCode === "lđ" || lowerName.includes("lao động")) {
      icon = Briefcase;
    } else if (lowerCode === "tv" || lowerName.includes("tư vấn")) {
      icon = MessageSquare;
    } else if (lowerCode === "đđ" || lowerName.includes("đất đai") || lowerName.includes("bất động sản")) {
      icon = MapPin;
    } else if (lowerCode === "dn" || lowerName.includes("doanh nghiệp") || lowerName.includes("đầu tư")) {
      icon = Building2;
    }

    const colorMap: any = {
      "bg-blue-500": {
        bgGradient: "from-blue-500 to-indigo-500 shadow-blue-100",
        accentColor: "text-blue-600",
        hoverBorder: "hover:border-blue-200",
        badgeBg: "bg-blue-50 text-blue-600 border-blue-100"
      },
      "bg-rose-500": {
        bgGradient: "from-rose-500 to-pink-600 shadow-rose-100",
        accentColor: "text-rose-600",
        hoverBorder: "hover:border-rose-200",
        badgeBg: "bg-rose-50 text-rose-600 border-rose-100"
      },
      "bg-orange-500": {
        bgGradient: "from-[#01434e] to-[#0d6870] shadow-[#01434e]/20",
        accentColor: "text-[#01434e]",
        hoverBorder: "hover:border-[#d8e7e4]",
        badgeBg: "bg-[#eef5f4] text-[#01434e] border-[#d8e7e4]"
      },
      "bg-pink-500": {
        bgGradient: "from-pink-500 to-purple-500 shadow-pink-100",
        accentColor: "text-pink-600",
        hoverBorder: "hover:border-pink-200",
        badgeBg: "bg-pink-50 text-pink-600 border-pink-100"
      },
      "bg-purple-500": {
        bgGradient: "from-purple-500 to-indigo-600 shadow-purple-100",
        accentColor: "text-purple-600",
        hoverBorder: "hover:border-purple-200",
        badgeBg: "bg-purple-50 text-purple-600 border-purple-100"
      },
      "bg-emerald-500": {
        bgGradient: "from-emerald-500 to-teal-500 shadow-emerald-100",
        accentColor: "text-emerald-600",
        hoverBorder: "hover:border-emerald-200",
        badgeBg: "bg-emerald-50 text-emerald-600 border-emerald-100"
      },
      "bg-amber-500": {
        bgGradient: "from-amber-500 to-yellow-500 shadow-amber-100",
        accentColor: "text-amber-600",
        hoverBorder: "hover:border-amber-200",
        badgeBg: "bg-amber-50 text-amber-600 border-amber-100"
      },
      "bg-indigo-500": {
        bgGradient: "from-indigo-500 to-blue-600 shadow-indigo-100",
        accentColor: "text-[#0f766e]",
        hoverBorder: "hover:border-indigo-200",
        badgeBg: "bg-[#edf7f5] text-[#0f766e] border-[#cfe3e1]"
      },
      "bg-gray-500": {
        bgGradient: "from-slate-400 to-slate-600 shadow-slate-100",
        accentColor: "text-slate-600",
        hoverBorder: "hover:border-slate-300",
        badgeBg: "bg-slate-100 text-slate-600 border-slate-200"
      },
    };

    let colorKey = colorClass;
    if (!colorMap[colorKey]) {
      if (lowerCode === "ds" || lowerName.includes("dân sự")) {
        colorKey = "bg-orange-500";
      } else if (lowerCode === "hc" || lowerName.includes("hành chính")) {
        colorKey = "bg-blue-500";
      } else if (lowerCode === "hs" || lowerName.includes("hình sự")) {
        colorKey = "bg-rose-500";
      } else if (lowerCode === "hngđ" || lowerName.includes("hôn nhân") || lowerName.includes("gia đình")) {
        colorKey = "bg-pink-500";
      } else if (lowerCode === "kdtm" || lowerName.includes("kinh doanh") || lowerName.includes("thương mại")) {
        colorKey = "bg-purple-500";
      } else if (lowerCode === "lđ" || lowerName.includes("lao động")) {
        colorKey = "bg-emerald-500";
      } else if (lowerCode === "đđ" || lowerName.includes("đất đai") || lowerName.includes("bất động sản")) {
        colorKey = "bg-amber-500";
      } else if (lowerCode === "dn" || lowerName.includes("doanh nghiệp") || lowerName.includes("đầu tư")) {
        colorKey = "bg-indigo-500";
      } else if (lowerCode === "tv" || lowerName.includes("tư vấn")) {
        colorKey = "bg-blue-500";
      } else {
        colorKey = "bg-blue-500";
      }
    }

    return {
      icon,
      ...(colorMap[colorKey] || colorMap["bg-blue-500"])
    };
  };

  const filteredRecordTypes = useMemo(() => {
    return recordTypes.filter((type) => {
      if (activeTab === "active") return type.active === 1;
      if (activeTab === "core") {
        const c = (type.type_code || "").toUpperCase();
        return ["DS", "HC", "HS", "HNGĐ", "KDTM", "LĐ", "TV", "ĐĐ", "DN"].includes(c);
      }
      return true;
    });
  }, [recordTypes, activeTab]);

  return (
    <div className="space-y-6">
      {itemToDelete && (
        <div
          style={{ zIndex: 999999 }}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 custom-scrollbar"
        >
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-8">
              <h3 className="text-2xl font-bold font-serif text-[var(--color-text-dark)] mb-4">
                {t.deleteConfirmTitle}
              </h3>
              <p className="text-gray-700 text-lg">{t.deleteConfirmDesc}</p>
            </div>

            <div className="flex gap-4 p-6 justify-center">
              <button
                onClick={() => setItemToDelete(null)}
                className="px-6 py-2.5 text-gray-700 bg-white border border-gray-300 font-medium rounded-lg transition-all duration-300 hover:bg-gray-50 transition-all duration-300 active:scale-95"
              >
                {t.no}
              </button>
              <button
                onClick={handleDelete}
                className="px-6 py-2.5 bg-red-600 text-white font-medium rounded-lg transition-all duration-300 hover:bg-red-700 transition-all duration-300 active:scale-95 flex items-center gap-2"
              >
                <Trash2 size={18} /> {t.yes}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-2xl font-bold text-slate-800 font-serif">
            {t.title}
          </h3>
          <p className="text-slate-500 mt-1">{t.subtitle}</p>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-md border border-slate-100 overflow-hidden">
        {/* Header Section */}
        <div className="p-6 md:p-8 border-b border-slate-100 bg-gradient-to-r from-white via-slate-50/50 to-white">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#dff3ef] to-[#dbeafe] flex items-center justify-center text-[#0f766e] shadow-inner">
                <FileType size={24} className="animate-pulse" />
              </div>
              <div>
                <h4 className="text-2xl font-black text-slate-800 tracking-tight">
                  {language === "vi" ? "DANH SÁCH LOẠI HỒ SƠ" : "RECORD TYPES LIST"}
                </h4>
                <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold mt-0.5">
                  {language === "vi" ? "Cấu hình phân loại hệ thống" : "System classification config"}
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowAddType(true)}
              className="flex items-center justify-center gap-2 px-5 py-3 bg-gradient-to-r from-[#7c3aed] via-[#db2777] to-[#f97316] hover:brightness-110 transition-all duration-300 shadow-lg shadow-fuchsia-500/20 text-white rounded-2xl font-bold text-sm tracking-wide active:scale-95 transform"
            >
              <Plus size={18} />
              {t.addRecordType}
            </button>
          </div>

          {/* Image 3 Inspired Filter Tab Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100/80 border border-slate-200/40 rounded-2xl w-fit">
              <button
                onClick={() => setActiveTab("all")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 ${
                  activeTab === "all"
                    ? "bg-white text-slate-800 shadow-sm border border-slate-200/50"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/40"
                }`}
              >
                {language === "vi" ? "Tất cả loại hồ sơ" : "All record types"}
              </button>
              <button
                onClick={() => setActiveTab("active")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 ${
                  activeTab === "active"
                    ? "bg-white text-slate-800 shadow-sm border border-slate-200/50"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/40"
                }`}
              >
                {language === "vi" ? "Đang hoạt động" : "Active only"}
              </button>
              <button
                onClick={() => setActiveTab("core")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 ${
                  activeTab === "core"
                    ? "bg-white text-slate-800 shadow-sm border border-slate-200/50"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/40"
                }`}
              >
                {language === "vi" ? "Phân loại chính" : "Core categories"}
              </button>
            </div>
            
            <div className="text-right hidden md:block">
              <span className="text-[11px] font-bold tracking-widest text-slate-400 font-mono">
                LAWFIRM ERP CATEGORIES
              </span>
            </div>
          </div>
        </div>

        {showAddType && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 transform transition-all duration-300 animate-in fade-in zoom-in-95">
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">
                  {editingType ? t.editRecordType : t.addRecordType}
                </h3>
                <button
                  onClick={closeForm}
                  className="text-slate-400 hover:text-slate-600 bg-white hover:bg-slate-100 p-1.5 rounded-full border border-slate-200/60 shadow-sm transition-colors"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    {t.typeCode}
                  </label>
                  <input
                    type="text"
                    value={formData.type_code}
                    onChange={(e) =>
                      setFormData({ ...formData, type_code: e.target.value })
                    }
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all placeholder-slate-400"
                    placeholder={t.typeCodePlaceholder}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    {t.typeName}
                  </label>
                  <input
                    type="text"
                    value={formData.type_name}
                    onChange={(e) =>
                      setFormData({ ...formData, type_name: e.target.value })
                    }
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all placeholder-slate-400"
                    placeholder={t.typeNamePlaceholder}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    {t.description}
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) =>
                      setFormData({ ...formData, description: e.target.value })
                    }
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all placeholder-slate-400"
                    rows={3}
                    placeholder={t.descriptionPlaceholder}
                  ></textarea>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    {t.displayColor}
                  </label>
                  <div className="flex gap-2.5 pt-1">
                    {[
                      "bg-blue-500",
                      "bg-rose-500",
                      "bg-orange-500",
                      "bg-pink-500",
                      "bg-purple-500",
                      "bg-emerald-500",
                      "bg-gray-500",
                    ].map((color, i) => (
                      <button
                        key={i}
                        onClick={() =>
                          setFormData({ ...formData, display_color: color })
                        }
                        className={`w-8 h-8 rounded-full ${color} border-2 ${formData.display_color === color ? "border-slate-800 scale-110 ring-4 ring-slate-100" : "border-white hover:scale-110"} shadow-md transition-all`}
                      ></button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="p-6 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/50">
                <button
                  onClick={closeForm}
                  className="px-4 py-2.5 text-slate-600 text-sm font-bold bg-white border border-slate-200 rounded-xl transition-all hover:bg-slate-50 active:scale-95"
                >
                  {t.cancel}
                </button>
                <button
                  onClick={handleCreateOrUpdate}
                  disabled={!formData.type_code || !formData.type_name}
                  className="px-5 py-2.5 bg-gradient-to-r from-[#0f766e] via-[#0891b2] to-[#2563eb] hover:brightness-110 shadow-md shadow-cyan-500/20 text-white text-sm font-bold transition-all rounded-xl active:scale-95 disabled:opacity-50"
                >
                  {t.save}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic List Grid */}
        <div className="p-6 md:p-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 bg-slate-50/20">
          {filteredRecordTypes.map((type) => {
            const style = getCardStyle(type.display_color, type.type_code, type.type_name);
            const IconComponent = style.icon;
            
            return (
              <div
                key={type.id}
                className={`group relative bg-white border border-slate-100 rounded-[28px] p-7 flex flex-col justify-between h-full hover:shadow-xl hover:shadow-indigo-50/20 hover:scale-[1.02] ${style.hoverBorder} transition-all duration-300`}
              >
                <div>
                  {/* Card Header: Icon Badge & Edit/Delete Actions */}
                  <div className="flex items-start justify-between mb-6">
                    <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${style.bgGradient} shadow-md flex items-center justify-center text-white transform transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3`}>
                      <IconComponent size={24} />
                    </div>
                    
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                      {(!myPermissions || myPermissions.manageWeb) && (
                        <>
                          <button
                            onClick={() => handleEdit(type)}
                            className="p-2 text-slate-500 hover:text-[#0f766e] hover:bg-[#edf7f5] rounded-xl transition-all active:scale-95"
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            onClick={() => setItemToDelete(type.id)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all active:scale-95"
                          >
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Card Body */}
                  <h5 className="text-lg font-black text-slate-800 tracking-tight mb-2 group-hover:text-[#0f766e] transition-colors duration-200">
                    {type.type_name}
                  </h5>
                  <p className="text-slate-400 text-xs leading-relaxed mb-6 line-clamp-3">
                    {type.description || (language === "vi" ? "Chưa có mô tả chi tiết cho loại hồ sơ này." : "No description provided.")}
                  </p>
                </div>

                {/* Card Footer: Interactive Link & Status Info */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between mt-auto">
                  <span
                    onClick={() => {
                      setSelectedTypeForDetail(type);
                    }}
                    className={`inline-flex items-center gap-1 text-xs font-bold ${style.accentColor} hover:underline cursor-pointer`}
                  >
                    {language === "vi" ? "Xem chi tiết" : "View details"}
                    <ChevronRight size={13} className="transform transition-transform duration-200 group-hover:translate-x-1" />
                  </span>
                  
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded-md border ${style.badgeBg}`}>
                      {type.type_code}
                    </span>
                    {type.active === 1 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" title={language === "vi" ? "Đang hoạt động" : "Active"} />
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {selectedTypeForDetail && (() => {
        const style = getCardStyle(selectedTypeForDetail.display_color, selectedTypeForDetail.type_code, selectedTypeForDetail.type_name);
        const IconComponent = style.icon;
        const categoryRecords = records.filter(
          (r: any) => r.category === selectedTypeForDetail.type_name
        );
        
        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-100 transform transition-all duration-300 animate-in fade-in zoom-in-95 my-8">
              {/* Modal Header */}
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 to-white">
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${style.bgGradient} shadow-md flex items-center justify-center text-white`}>
                    <IconComponent size={22} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-black text-slate-800 tracking-tight">
                        {selectedTypeForDetail.type_name}
                      </h3>
                      <span className={`text-[11px] font-extrabold tracking-wider uppercase px-2 py-0.5 rounded-md border ${style.badgeBg}`}>
                        {selectedTypeForDetail.type_code}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 font-medium mt-0.5">
                      {language === "vi" ? "Thông tin chi tiết phân loại hệ thống" : "System classification detailed information"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedTypeForDetail(null)}
                  className="text-slate-400 hover:text-slate-600 bg-white hover:bg-slate-100 p-2 rounded-full border border-slate-200/60 shadow-sm transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto custom-scrollbar">
                {/* Info Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50/50 rounded-2xl p-5 border border-slate-100/80">
                    <span className="block text-xs font-extrabold uppercase tracking-widest text-slate-400 mb-2">
                      {language === "vi" ? "Mô tả phân loại" : "Category Description"}
                    </span>
                    <p className="text-slate-600 text-sm leading-relaxed whitespace-pre-line">
                      {selectedTypeForDetail.description || 
                        (language === "vi" ? "Không có mô tả chi tiết cho loại hồ sơ này." : "No description provided.")}
                    </p>
                  </div>

                  <div className="bg-slate-50/50 rounded-2xl p-5 border border-slate-100/80 flex flex-col justify-between">
                    <div>
                      <span className="block text-xs font-extrabold uppercase tracking-widest text-slate-400 mb-3">
                        {language === "vi" ? "Thông số cơ bản" : "Key Properties"}
                      </span>
                      <div className="space-y-2.5">
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-slate-500">{language === "vi" ? "Mã loại" : "Type Code"}</span>
                          <span className="font-bold text-slate-800">{selectedTypeForDetail.type_code}</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-slate-500">{language === "vi" ? "Trạng thái" : "Status"}</span>
                          <span className="flex items-center gap-1.5 font-bold text-slate-800">
                            <span className={`w-2 h-2 rounded-full ${selectedTypeForDetail.active === 1 ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
                            {selectedTypeForDetail.active === 1 
                              ? (language === "vi" ? "Đang hoạt động" : "Active") 
                              : (language === "vi" ? "Ngưng hoạt động" : "Inactive")}
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-slate-500">{language === "vi" ? "Màu nhận diện" : "Display Color"}</span>
                          <div className="flex items-center gap-1.5">
                            <span className={`w-3.5 h-3.5 rounded-full ${selectedTypeForDetail.display_color || "bg-blue-500"} border border-white shadow-sm`} />
                            <span className="text-xs font-medium text-slate-500 capitalize">{selectedTypeForDetail.display_color?.replace("bg-", "").replace("-500", "")}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-slate-200/60 flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-700">{language === "vi" ? "Hồ sơ đang quản lý" : "Managed cases"}</span>
                      <span className={`text-lg font-black px-3 py-1 rounded-xl bg-white border border-slate-200/80 shadow-sm ${style.accentColor}`}>
                        {categoryRecords.length}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Case Lists Section */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <FolderOpen size={16} className={style.accentColor} />
                      {language === "vi" ? "Danh sách hồ sơ thuộc nhóm" : "Cases in this group"}
                    </h4>
                    <span className="text-xs font-bold text-slate-400">
                      {language === "vi" ? `Tổng số: ${categoryRecords.length}` : `Total: ${categoryRecords.length}`}
                    </span>
                  </div>

                  {categoryRecords.length > 0 ? (
                    <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm max-h-64 overflow-y-auto bg-white custom-scrollbar">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase tracking-wider">
                            <th className="p-3.5 font-bold">{language === "vi" ? "Mã hồ sơ" : "Case ID"}</th>
                            <th className="p-3.5 font-bold">{language === "vi" ? "Tên vụ việc / Khách hàng" : "Case Title / Client"}</th>
                            <th className="p-3.5 font-bold">{language === "vi" ? "Luật sư phụ trách" : "Assignee"}</th>
                            <th className="p-3.5 font-bold">{language === "vi" ? "Trạng thái" : "Status"}</th>
                            <th className="p-3.5 text-right font-bold">{language === "vi" ? "Thao tác" : "Action"}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700">
                          {categoryRecords.map((rec: any) => (
                            <tr key={rec.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="p-3.5 font-mono font-bold text-slate-900">{rec.id || rec.code || "#Hồ sơ"}</td>
                              <td className="p-3.5">
                                <div className="font-bold text-slate-800 line-clamp-1">{rec.title}</div>
                                <div className="text-slate-400 mt-0.5 text-[10px]">{language === "vi" ? `Khách hàng: ${rec.client || "Chưa rõ"}` : `Client: ${rec.client || "N/A"}`}</div>
                              </td>
                              <td className="p-3.5 font-medium text-slate-600">{rec.mainAssignee || "-"}</td>
                              <td className="p-3.5">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  rec.status === "Hoàn thành" || rec.status === "Completed"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                                    : rec.status === "Đang xử lý" || rec.status === "In Progress"
                                    ? "bg-blue-50 text-blue-700 border-blue-100"
                                    : rec.status === "Quá hạn" || rec.status === "Overdue"
                                    ? "bg-red-50 text-red-700 border-red-100"
                                    : "bg-slate-50 text-slate-600 border-slate-100"
                                }`}>
                                  {rec.status}
                                </span>
                              </td>
                              <td className="p-3.5 text-right">
                                <button
                                  onClick={() => {
                                    if (setSelectedCategory && setParentActiveTab) {
                                      setSelectedCategory(selectedTypeForDetail.type_name);
                                      setParentActiveTab("records");
                                      setSelectedTypeForDetail(null);
                                    }
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-all cursor-pointer inline-flex items-center gap-1`}
                                >
                                  {language === "vi" ? "Xem" : "View"}
                                  <ChevronRight size={10} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="text-center py-8 px-4 border border-dashed border-slate-200 bg-slate-50/30 rounded-2xl">
                      <FolderOpen size={32} className="mx-auto text-slate-300 mb-2.5" />
                      <p className="text-slate-500 text-xs font-medium">
                        {language === "vi" 
                          ? "Không tìm thấy hồ sơ nào thuộc nhóm này trong hệ thống." 
                          : "No cases registered under this classification yet."}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-6 border-t border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedTypeForDetail(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-100 bg-white transition-all active:scale-95 cursor-pointer text-xs order-2 sm:order-1"
                >
                  {language === "vi" ? "Đóng cửa sổ" : "Close window"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (setSelectedCategory && setParentActiveTab) {
                      setSelectedCategory(selectedTypeForDetail.type_name);
                      setParentActiveTab("records");
                      setSelectedTypeForDetail(null);
                    }
                  }}
                  className={`px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-all active:scale-95 cursor-pointer text-xs shadow-md shadow-indigo-100 flex items-center justify-center gap-1.5 order-1 sm:order-2`}
                >
                  {language === "vi" ? "Đi tới Quản lý hồ sơ" : "Go to Case Management"}
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
